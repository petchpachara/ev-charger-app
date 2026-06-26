import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, HttpStatus, ExecutionContext, CanActivate } from '@nestjs/common';
import request from 'supertest';
import { PricingController } from '../pricing.controller';
import { PaymentController } from '../payment.controller';
import { InvoiceController } from '../invoice.controller';
import { PricingService } from '../pricing.service';
import { PaymentService } from '../payment.service';
import { PrismaService } from '../../foundation/prisma';
import { DomainEventBus } from '../../foundation/events';
import { PAYMENT_PROVIDER } from '../../foundation/payment/payment-provider.interface';
import { JwtAuthGuard } from '../../foundation/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../foundation/auth/guards/roles.guard';
import { AllExceptionsFilter } from '../../foundation/http/all-exceptions.filter';

// Mock guards — skip real JWT/RBAC
const mockUser = { userId: 'user-1', roles: ['EV_OWNER'] };

const MockJwtAuthGuard: CanActivate = {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    req.user = mockUser;
    return true;
  },
};

const mockPrismaService: any = {
  pricingConfig: {
    findMany: vi.fn(),
  },
  payment: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
  invoice: {
    findUnique: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
  },
  chargingSession: {
    findUnique: vi.fn(),
  },
  connector: {
    findUnique: vi.fn(),
  },
};

const mockEventBus = {
  publish: vi.fn(),
  createEvent: vi.fn().mockReturnValue({
    id: 'evt-1',
    name: 'test',
    occurredAt: new Date().toISOString(),
    payload: {},
  }),
};

const mockPaymentProvider = {
  charge: vi.fn(),
  refund: vi.fn(),
  verifyWebhook: vi.fn(),
};

describe('Pricing & Payment Controllers (Integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PricingController, PaymentController, InvoiceController],
      providers: [
        PricingService,
        PaymentService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: DomainEventBus, useValue: mockEventBus },
        { provide: PAYMENT_PROVIDER, useValue: mockPaymentProvider },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(MockJwtAuthGuard)
      .overrideGuard(RolesGuard)
      .useValue(MockJwtAuthGuard)
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /api/v1/pricing/current-rate', () => {
    it('should return current rates', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue([
        {
          pricingTier: 'AC_STANDARD',
          connectorType: 'AC_TYPE_2',
          peakRatePerKwh: 7,
          offPeakRatePerKwh: 5,
          peakHoursStart: '08:00',
          peakHoursEnd: '10:00',
          isActive: true,
        },
      ]);

      const response = await request(app.getHttpServer())
        .get('/api/v1/pricing/current-rate')
        .expect(HttpStatus.OK);

      expect(response.body.rates).toHaveLength(1);
      expect(response.body.rates[0].pricingTier).toBe('AC_STANDARD');
      expect(response.body.rates[0]).toHaveProperty('currentRate');
      expect(response.body.rates[0]).toHaveProperty('period');
    });

    it('should return empty rates when no configs exist', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue([]);

      const response = await request(app.getHttpServer())
        .get('/api/v1/pricing/current-rate')
        .expect(HttpStatus.OK);

      expect(response.body.rates).toEqual([]);
    });
  });

  describe('GET /api/v1/pricing/estimate', () => {
    it('should return cost estimate for valid params', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue([
        {
          pricingTier: 'DC_FAST',
          connectorType: 'DC_CCS2',
          peakRatePerKwh: 11,
          offPeakRatePerKwh: 8,
          peakHoursStart: '08:00',
          peakHoursEnd: '10:00',
          isActive: true,
        },
        {
          pricingTier: 'DC_FAST',
          connectorType: 'DC_CCS2',
          peakRatePerKwh: 11,
          offPeakRatePerKwh: 8,
          peakHoursStart: '17:00',
          peakHoursEnd: '20:00',
          isActive: true,
        },
      ]);

      const response = await request(app.getHttpServer())
        .get('/api/v1/pricing/estimate?pricingTier=DC_FAST&kwh=30')
        .expect(HttpStatus.OK);

      expect(response.body.pricingTier).toBe('DC_FAST');
      expect(response.body.kwh).toBe(30);
      expect(response.body.estimatedCost).toBeGreaterThan(0);
      expect(response.body).toHaveProperty('rate');
      expect(response.body).toHaveProperty('period');
    });

    it('should return 404 for unknown pricing tier', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue([]);

      await request(app.getHttpServer())
        .get('/api/v1/pricing/estimate?pricingTier=UNKNOWN&kwh=10')
        .expect(HttpStatus.NOT_FOUND);
    });
  });

  describe('GET /api/v1/payments/me', () => {
    it('should return paginated payment history', async () => {
      mockPrismaService.payment.findMany.mockResolvedValue([
        { id: 'p-1', amount: 285, status: 'COMPLETED', invoices: [] },
      ]);
      mockPrismaService.payment.count.mockResolvedValue(1);

      const response = await request(app.getHttpServer())
        .get('/api/v1/payments/me')
        .expect(HttpStatus.OK);

      expect(response.body.items).toHaveLength(1);
      expect(response.body.meta).toBeDefined();
      expect(response.body.meta.total).toBe(1);
    });

    it('should accept pagination params', async () => {
      mockPrismaService.payment.findMany.mockResolvedValue([]);
      mockPrismaService.payment.count.mockResolvedValue(50);

      const response = await request(app.getHttpServer())
        .get('/api/v1/payments/me?page=2&limit=5')
        .expect(HttpStatus.OK);

      expect(response.body.meta.page).toBe(2);
      expect(response.body.meta.limit).toBe(5);
    });
  });

  describe('GET /api/v1/invoices/:id', () => {
    it('should return invoice detail for own invoice', async () => {
      mockPrismaService.invoice.findUnique.mockResolvedValue({
        id: 'inv-1',
        userId: 'user-1',
        invoiceNumber: 'INV-20240104-0001',
        energyKwh: 25,
        totalAmount: 285,
        payment: { id: 'p-1', status: 'COMPLETED' },
      });

      const response = await request(app.getHttpServer())
        .get('/api/v1/invoices/inv-1')
        .expect(HttpStatus.OK);

      expect(response.body.invoiceNumber).toBe('INV-20240104-0001');
      expect(response.body.totalAmount).toBe(285);
    });

    it('should return 404 for non-existent invoice', async () => {
      mockPrismaService.invoice.findUnique.mockResolvedValue(null);

      await request(app.getHttpServer())
        .get('/api/v1/invoices/non-existent')
        .expect(HttpStatus.NOT_FOUND);
    });

    it('should return 403 for invoice belonging to another user', async () => {
      mockPrismaService.invoice.findUnique.mockResolvedValue({
        id: 'inv-1',
        userId: 'other-user',
        payment: {},
      });

      await request(app.getHttpServer())
        .get('/api/v1/invoices/inv-1')
        .expect(HttpStatus.FORBIDDEN);
    });
  });

  describe('POST /api/v1/payments/:id/retry', () => {
    it('should retry a FAILED payment', async () => {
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
        transactionId: 'txn-retry',
        referenceId: 'session-1',
        status: 'completed',
      });
      mockPrismaService.payment.update.mockResolvedValue({
        id: 'p-1',
        status: 'COMPLETED',
        providerRef: 'txn-retry',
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

      const response = await request(app.getHttpServer())
        .post('/api/v1/payments/p-1/retry')
        .expect(HttpStatus.OK);

      expect(response.body.status).toBe('COMPLETED');
    });

    it('should return 409 for non-FAILED payment', async () => {
      mockPrismaService.payment.findUnique.mockResolvedValue({
        id: 'p-1',
        userId: 'user-1',
        status: 'COMPLETED',
      });

      await request(app.getHttpServer())
        .post('/api/v1/payments/p-1/retry')
        .expect(HttpStatus.CONFLICT);
    });
  });
});
