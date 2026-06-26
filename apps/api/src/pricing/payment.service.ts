import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../foundation/prisma';
import { DomainEventBus, OnDomainEvent, DomainEvent } from '../foundation/events';
import {
  PAYMENT_PROVIDER,
  PaymentProvider,
} from '../foundation/payment/payment-provider.interface';
import { NotFoundError, ForbiddenError, ConflictError } from '../foundation/http';
import { PricingService } from './pricing.service';

@Injectable()
export class PaymentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricingService: PricingService,
    private readonly eventBus: DomainEventBus,
    @Inject(PAYMENT_PROVIDER)
    private readonly paymentProvider: PaymentProvider,
  ) {}

  /**
   * Handle charging session completed event.
   * Calculate cost, create payment, generate invoice.
   */
  @OnDomainEvent('charging.session.completed')
  async handleSessionCompleted(event: DomainEvent): Promise<void> {
    const { sessionId, userId, connectorId } = event.payload;

    // Get session data
    const session = await this.prisma.chargingSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) return;

    // Get connector for pricing tier
    const connector = await this.prisma.connector.findUnique({
      where: { id: connectorId },
    });

    if (!connector) return;

    const totalKwh = session.meterEnd ?? session.currentKwh ?? 0;
    const idleFee = session.totalIdleFee ?? 0;
    const sessionStartTime = session.startTime ?? session.createdAt;

    // Calculate cost
    const costResult = await this.pricingService.calculateCost(
      connector.pricingTier,
      totalKwh,
      idleFee,
      sessionStartTime,
    );

    // Charge via payment provider
    const chargeResult = await this.paymentProvider.charge({
      amount: Math.round(costResult.totalAmount * 100), // satang
      currency: 'THB',
      referenceId: sessionId,
      description: `Charging session ${sessionId}`,
      metadata: { userId, connectorId, kwh: totalKwh },
    });

    // Create payment
    const payment = await this.prisma.payment.create({
      data: {
        userId,
        sessionId,
        amount: costResult.totalAmount,
        energyCost: costResult.energyCost,
        idleFee: costResult.idleFee,
        status: chargeResult.success ? 'COMPLETED' : 'FAILED',
        providerRef: chargeResult.transactionId,
        paidAt: chargeResult.success ? new Date() : null,
      },
    });

    // Generate invoice if payment succeeded
    if (chargeResult.success) {
      await this.generateInvoice(payment.id, userId, {
        energyKwh: totalKwh,
        durationMinutes: this.calculateDurationMinutes(
          sessionStartTime,
          session.endTime ?? new Date(),
        ),
        ratePerKwh: costResult.ratePerKwh,
        energyCost: costResult.energyCost,
        idleFee: costResult.idleFee,
        totalAmount: costResult.totalAmount,
      });
    }

    // Publish payment event
    const paymentEvent = this.eventBus.createEvent(
      'pricing.payment.completed',
      {
        paymentId: payment.id,
        sessionId,
        userId,
        amount: costResult.totalAmount,
        status: payment.status,
      },
    );
    this.eventBus.publish(paymentEvent);
  }

  /**
   * Generate invoice for a payment.
   */
  async generateInvoice(
    paymentId: string,
    userId: string,
    data: {
      energyKwh: number;
      durationMinutes: number;
      ratePerKwh: number;
      energyCost: number;
      idleFee: number;
      totalAmount: number;
    },
  ) {
    const invoiceNumber = await this.generateInvoiceNumber();

    return this.prisma.invoice.create({
      data: {
        paymentId,
        userId,
        invoiceNumber,
        energyKwh: data.energyKwh,
        durationMinutes: data.durationMinutes,
        ratePerKwh: data.ratePerKwh,
        energyCost: data.energyCost,
        idleFee: data.idleFee,
        totalAmount: data.totalAmount,
        issuedAt: new Date(),
      },
    });
  }

  /**
   * Generate sequential invoice number: INV-YYYYMMDD-NNNN
   */
  async generateInvoiceNumber(): Promise<string> {
    const now = new Date();
    const dateStr =
      now.getFullYear().toString() +
      (now.getMonth() + 1).toString().padStart(2, '0') +
      now.getDate().toString().padStart(2, '0');

    const count = await this.prisma.invoice.count({
      where: {
        invoiceNumber: { startsWith: `INV-${dateStr}` },
      },
    });

    const seq = (count + 1).toString().padStart(4, '0');
    return `INV-${dateStr}-${seq}`;
  }

  /**
   * Get user's payment history (paginated).
   */
  async getPaymentHistory(
    userId: string,
    page: number,
    limit: number,
  ) {
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { invoices: { select: { id: true, invoiceNumber: true } } },
      }),
      this.prisma.payment.count({ where: { userId } }),
    ]);

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get invoice detail (only own).
   */
  async getInvoice(invoiceId: string, userId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { payment: true },
    });

    if (!invoice) {
      throw new NotFoundError('Invoice not found', 'INVOICE_NOT_FOUND');
    }

    if (invoice.userId !== userId) {
      throw new ForbiddenError(
        'Access denied to this invoice',
        'INVOICE_FORBIDDEN',
      );
    }

    return invoice;
  }

  /**
   * Retry a FAILED payment (mock: just update to COMPLETED).
   */
  async retryPayment(paymentId: string, userId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      throw new NotFoundError('Payment not found', 'PAYMENT_NOT_FOUND');
    }

    if (payment.userId !== userId) {
      throw new ForbiddenError(
        'Access denied to this payment',
        'PAYMENT_FORBIDDEN',
      );
    }

    if (payment.status !== 'FAILED') {
      throw new ConflictError(
        'Only FAILED payments can be retried',
        'PAYMENT_NOT_RETRYABLE',
      );
    }

    // Mock retry: charge again
    const chargeResult = await this.paymentProvider.charge({
      amount: Math.round(payment.amount * 100),
      currency: 'THB',
      referenceId: payment.sessionId,
      description: `Retry payment ${paymentId}`,
    });

    const updatedPayment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: chargeResult.success ? 'COMPLETED' : 'FAILED',
        providerRef: chargeResult.transactionId,
        paidAt: chargeResult.success ? new Date() : null,
      },
    });

    // Generate invoice on successful retry
    if (chargeResult.success) {
      const session = await this.prisma.chargingSession.findUnique({
        where: { id: payment.sessionId },
      });

      if (session) {
        const startTime = session.startTime ?? session.createdAt;
        const endTime = session.endTime ?? new Date();
        const connector = await this.prisma.connector.findUnique({
          where: { id: session.connectorId },
        });

        const configs = await this.prisma.pricingConfig.findMany({
          where: { pricingTier: connector?.pricingTier ?? '', isActive: true },
        });

        const ratePerKwh =
          configs.length > 0 ? configs[0].peakRatePerKwh : 0;

        await this.generateInvoice(paymentId, userId, {
          energyKwh: session.meterEnd ?? session.currentKwh ?? 0,
          durationMinutes: this.calculateDurationMinutes(startTime, endTime),
          ratePerKwh,
          energyCost: payment.energyCost,
          idleFee: payment.idleFee,
          totalAmount: payment.amount,
        });
      }
    }

    return updatedPayment;
  }

  private calculateDurationMinutes(start: Date, end: Date): number {
    return Math.round((end.getTime() - start.getTime()) / 60000);
  }
}
