import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { PaymentService } from '../payment.service';
import { PricingService } from '../pricing.service';
import { PrismaService } from '../../foundation/prisma';
import { DomainEventBus } from '../../foundation/events';
import { PAYMENT_PROVIDER } from '../../foundation/payment/payment-provider.interface';
import { NotFoundError, ForbiddenError, ConflictError } from '../../foundation/http';

const mockPrismaService: any = {
  chargingSession: {
    findUnique: vi.fn(),
  },
  connector: {
    findUnique: vi.fn(),
  },
  payment: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
  },
  invoice: {
    create: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
  },
  pricingConfig: {
    findMany: vi.fn(),
  },
};

const mockPricingService = {
  calculateCost: vi.fn(),
};

const mockEventBus = {
  publish: vi.fn(),
  createEvent: vi.fn().mockReturnValue({
    id: 'evt-1',
    name: 'pricing.payment.completed',
    occurredAt: '2024-01-04T12:00:00.000Z',
    payload: {},
  }),
};

const mockPaymentProvider = {
  charge: vi.fn(),
  refund: vi.fn(),
  verifyWebhook: vi.fn(),
};

describe('PaymentService', () => {
  let service: PaymentService;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: PricingService, useValue: mockPricingService },
        { provide: DomainEventBus, useValue: mockEventBus },
        { provide: PAYMENT_PROVIDER, useValue: mockPaymentProvider },
      ],
    }).compile();

    service = module.get<PaymentService>(PaymentService);
  });

  describe('handleSessionCompleted', () => {
    const sessionCompletedEvent = {
      id: 'evt-1',
      name: 'charging.session.completed',
      occurredAt: '2024-01-04T12:00:00.000Z',
      payload: {
        sessionId: 'session-1',
        userId: 'user-1',
        connectorId: 'conn-1',
        stationId: 'station-1',
        totalKwh: 25,
      },
    };

    const mockSession = {
      id: 'session-1',
      userId: 'user-1',
      connectorId: 'conn-1',
      stationId: 'station-1',
      meterEnd: 25,
      currentKwh: 25,
      totalIdleFee: 10,
      startTime: new Date('2024-01-04T09:00:00'),
      endTime: new Date('2024-01-04T09:45:00'),
      createdAt: new Date('2024-01-04T08:55:00'),
    };

    const mockConnector = {
      id: 'conn-1',
      stationId: 'station-1',
      connectorType: 'DC_CCS2',
      pricingTier: 'DC_FAST',
      powerKw: 50,
    };

    it('should calculate cost, create payment, and generate invoice on session complete', async () => {
      mockPrismaService.chargingSession.findUnique.mockResolvedValue(mockSession);
      mockPrismaService.connector.findUnique.mockResolvedValue(mockConnector);
      mockPricingService.calculateCost.mockResolvedValue({
        energyCost: 275,
        idleFee: 10,
        totalAmount: 285,
        ratePerKwh: 11,
        period: 'peak',
      });
      mockPaymentProvider.charge.mockResolvedValue({
        success: true,
        transactionId: 'txn-123',
        referenceId: 'session-1',
        status: 'completed',
      });
      mockPrismaService.payment.create.mockResolvedValue({
        id: 'payment-1',
        userId: 'user-1',
        sessionId: 'session-1',
        amount: 285,
        energyCost: 275,
        idleFee: 10,
        status: 'COMPLETED',
        providerRef: 'txn-123',
        paidAt: new Date(),
      });
      mockPrismaService.invoice.count.mockResolvedValue(0);
      mockPrismaService.invoice.create.mockResolvedValue({
        id: 'inv-1',
        invoiceNumber: 'INV-20240104-0001',
      });

      await service.handleSessionCompleted(sessionCompletedEvent);

      expect(mockPricingService.calculateCost).toHaveBeenCalledWith(
        'DC_FAST',
        25,
        10,
        mockSession.startTime,
      );
      expect(mockPaymentProvider.charge).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 28500, // 285 * 100 satang
          currency: 'THB',
          referenceId: 'session-1',
        }),
      );
      expect(mockPrismaService.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'user-1',
          sessionId: 'session-1',
          amount: 285,
          status: 'COMPLETED',
        }),
      });
      expect(mockPrismaService.invoice.create).toHaveBeenCalled();
      expect(mockEventBus.publish).toHaveBeenCalled();
    });

    it('should create FAILED payment when charge fails', async () => {
      mockPrismaService.chargingSession.findUnique.mockResolvedValue(mockSession);
      mockPrismaService.connector.findUnique.mockResolvedValue(mockConnector);
      mockPricingService.calculateCost.mockResolvedValue({
        energyCost: 275,
        idleFee: 10,
        totalAmount: 285,
        ratePerKwh: 11,
        period: 'peak',
      });
      mockPaymentProvider.charge.mockResolvedValue({
        success: false,
        transactionId: 'txn-fail',
        referenceId: 'session-1',
        status: 'failed',
        errorCode: 'INSUFFICIENT_FUNDS',
      });
      mockPrismaService.payment.create.mockResolvedValue({
        id: 'payment-1',
        status: 'FAILED',
      });

      await service.handleSessionCompleted(sessionCompletedEvent);

      expect(mockPrismaService.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: 'FAILED',
          paidAt: null,
        }),
      });
      // No invoice should be created
      expect(mockPrismaService.invoice.create).not.toHaveBeenCalled();
    });

    it('should do nothing when session not found', async () => {
      mockPrismaService.chargingSession.findUnique.mockResolvedValue(null);

      await service.handleSessionCompleted(sessionCompletedEvent);

      expect(mockPricingService.calculateCost).not.toHaveBeenCalled();
      expect(mockPaymentProvider.charge).not.toHaveBeenCalled();
    });

    it('should do nothing when connector not found', async () => {
      mockPrismaService.chargingSession.findUnique.mockResolvedValue(mockSession);
      mockPrismaService.connector.findUnique.mockResolvedValue(null);

      await service.handleSessionCompleted(sessionCompletedEvent);

      expect(mockPricingService.calculateCost).not.toHaveBeenCalled();
    });
  });

  describe('generateInvoiceNumber', () => {
    it('should generate INV-YYYYMMDD-0001 for first invoice of the day', async () => {
      mockPrismaService.invoice.count.mockResolvedValue(0);

      const result = await service.generateInvoiceNumber();

      expect(result).toMatch(/^INV-\d{8}-0001$/);
    });

    it('should increment counter based on existing invoices', async () => {
      mockPrismaService.invoice.count.mockResolvedValue(5);

      const result = await service.generateInvoiceNumber();

      expect(result).toMatch(/^INV-\d{8}-0006$/);
    });
  });

  describe('getPaymentHistory', () => {
    it('should return paginated payment history', async () => {
      const mockPayments = [
        { id: 'p-1', amount: 200, status: 'COMPLETED', invoices: [] },
        { id: 'p-2', amount: 150, status: 'COMPLETED', invoices: [] },
      ];
      mockPrismaService.payment.findMany.mockResolvedValue(mockPayments);
      mockPrismaService.payment.count.mockResolvedValue(10);

      const result = await service.getPaymentHistory('user-1', 1, 20);

      expect(result.items).toHaveLength(2);
      expect(result.meta).toEqual({
        total: 10,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
      expect(mockPrismaService.payment.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 20,
        include: { invoices: { select: { id: true, invoiceNumber: true } } },
      });
    });

    it('should calculate correct skip for page 2', async () => {
      mockPrismaService.payment.findMany.mockResolvedValue([]);
      mockPrismaService.payment.count.mockResolvedValue(25);

      await service.getPaymentHistory('user-1', 2, 10);

      expect(mockPrismaService.payment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 10, take: 10 }),
      );
    });
  });

  describe('getInvoice', () => {
    it('should return invoice when owned by user', async () => {
      const mockInvoice = {
        id: 'inv-1',
        userId: 'user-1',
        invoiceNumber: 'INV-20240104-0001',
        payment: { id: 'p-1' },
      };
      mockPrismaService.invoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await service.getInvoice('inv-1', 'user-1');

      expect(result).toEqual(mockInvoice);
    });

    it('should throw NotFoundError when invoice not found', async () => {
      mockPrismaService.invoice.findUnique.mockResolvedValue(null);

      await expect(
        service.getInvoice('non-existent', 'user-1'),
      ).rejects.toThrow(NotFoundError);
    });

    it('should throw ForbiddenError when invoice belongs to another user', async () => {
      mockPrismaService.invoice.findUnique.mockResolvedValue({
        id: 'inv-1',
        userId: 'other-user',
        payment: {},
      });

      await expect(
        service.getInvoice('inv-1', 'user-1'),
      ).rejects.toThrow(ForbiddenError);
    });
  });

  describe('retryPayment', () => {
    it('should retry FAILED payment and update to COMPLETED', async () => {
      mockPrismaService.payment.findUnique.mockResolvedValue({
        id: 'p-1',
        userId: 'user-1',
        sessionId: 'session-1',
        amount: 285,
        energyCost: 275,
        idleFee: 10,
        status: 'FAILED',
      });
      mockPaymentProvider.charge.mockResolvedValue({
        success: true,
        transactionId: 'txn-retry-123',
        referenceId: 'session-1',
        status: 'completed',
      });
      mockPrismaService.payment.update.mockResolvedValue({
        id: 'p-1',
        status: 'COMPLETED',
        providerRef: 'txn-retry-123',
      });
      mockPrismaService.chargingSession.findUnique.mockResolvedValue({
        id: 'session-1',
        connectorId: 'conn-1',
        meterEnd: 25,
        currentKwh: 25,
        startTime: new Date('2024-01-04T09:00:00'),
        endTime: new Date('2024-01-04T09:45:00'),
        createdAt: new Date('2024-01-04T08:55:00'),
      });
      mockPrismaService.connector.findUnique.mockResolvedValue({
        pricingTier: 'DC_FAST',
      });
      mockPrismaService.pricingConfig.findMany.mockResolvedValue([
        { peakRatePerKwh: 11 },
      ]);
      mockPrismaService.invoice.count.mockResolvedValue(0);
      mockPrismaService.invoice.create.mockResolvedValue({});

      const result = await service.retryPayment('p-1', 'user-1');

      expect(result.status).toBe('COMPLETED');
      expect(mockPaymentProvider.charge).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 28500 }),
      );
    });

    it('should throw NotFoundError when payment not found', async () => {
      mockPrismaService.payment.findUnique.mockResolvedValue(null);

      await expect(
        service.retryPayment('non-existent', 'user-1'),
      ).rejects.toThrow(NotFoundError);
    });

    it('should throw ForbiddenError when payment belongs to another user', async () => {
      mockPrismaService.payment.findUnique.mockResolvedValue({
        id: 'p-1',
        userId: 'other-user',
        status: 'FAILED',
      });

      await expect(
        service.retryPayment('p-1', 'user-1'),
      ).rejects.toThrow(ForbiddenError);
    });

    it('should throw ConflictError when payment is not FAILED', async () => {
      mockPrismaService.payment.findUnique.mockResolvedValue({
        id: 'p-1',
        userId: 'user-1',
        status: 'COMPLETED',
      });

      await expect(
        service.retryPayment('p-1', 'user-1'),
      ).rejects.toThrow(ConflictError);
    });
  });
});
