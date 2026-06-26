import { describe, it, expect, beforeEach, vi, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, HttpStatus, ExecutionContext, CanActivate } from '@nestjs/common';
import request from 'supertest';
import { BookingController } from '../booking.controller';
import { WaitlistController } from '../waitlist.controller';
import { BookingService } from '../booking.service';
import { WaitlistService } from '../waitlist.service';
import { BookingScheduler } from '../booking.scheduler';
import { PrismaService } from '../../foundation/prisma';
import { DomainEventBus } from '../../foundation/events';
import { JwtAuthGuard } from '../../foundation/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../foundation/auth/guards/roles.guard';
import { ScheduleModule } from '@nestjs/schedule';

// Mock guards for integration tests — skip real JWT/RBAC
const mockUser = { userId: 'test-user-1', roles: ['EV_OWNER'] };

const MockJwtAuthGuard: CanActivate = {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    req.user = mockUser;
    return true;
  },
};

const mockPrismaService: any = {
  connector: {
    findUnique: vi.fn(),
  },
  station: {
    findUnique: vi.fn(),
  },
  booking: {
    count: vi.fn(),
    create: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  waitlistEntry: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  $queryRaw: vi.fn(),
  withTransaction: vi.fn().mockImplementation(async (fn: Function) => {
    const mockTx: any = {
      $queryRaw: mockPrismaService.$queryRaw,
      booking: mockPrismaService.booking,
    };
    return fn(mockTx);
  }),
  $connect: vi.fn(),
  $disconnect: vi.fn(),
};

const mockEventBus = {
  publish: vi.fn(),
  createEvent: vi.fn().mockReturnValue({
    id: 'evt-1',
    name: 'test',
    occurredAt: '2024-01-01T00:00:00.000Z',
    payload: {},
  }),
};

describe('Booking Controller (Integration)', () => {
  let app: INestApplication;
  const now = new Date();
  const VALID_CONNECTOR_ID = '550e8400-e29b-41d4-a716-446655440001';
  const VALID_STATION_ID = '550e8400-e29b-41d4-a716-446655440002';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      controllers: [BookingController, WaitlistController],
      providers: [
        BookingService,
        WaitlistService,
        BookingScheduler,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: DomainEventBus, useValue: mockEventBus },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(MockJwtAuthGuard)
      .overrideGuard(RolesGuard)
      .useValue(MockJwtAuthGuard)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('POST /bookings', () => {
    const futureTime = new Date(now.getTime() + 60 * 60 * 1000);
    futureTime.setMinutes(futureTime.getMinutes() >= 30 ? 30 : 0, 0, 0);
    if (futureTime <= now) {
      futureTime.setMinutes(futureTime.getMinutes() + 30);
    }

    it('should create a booking and return 201', async () => {
      const mockConnector = {
        id: VALID_CONNECTOR_ID,
        stationId: VALID_STATION_ID,
        connectorType: 'DC_CCS2',
        powerKw: 50,
      };
      const mockBooking = {
        id: 'booking-1',
        userId: 'test-user-1',
        connectorId: VALID_CONNECTOR_ID,
        stationId: VALID_STATION_ID,
        startTime: futureTime,
        endTime: new Date(futureTime.getTime() + 60 * 60 * 1000),
        status: 'CONFIRMED',
        gracePeriodEnd: new Date(futureTime.getTime() + 15 * 60 * 1000),
        createdAt: now,
        updatedAt: now,
      };

      mockPrismaService.connector.findUnique.mockResolvedValue(mockConnector);
      mockPrismaService.booking.count.mockResolvedValue(0);
      mockPrismaService.$queryRaw.mockResolvedValue([]);
      mockPrismaService.booking.create.mockResolvedValue(mockBooking);

      const res = await request(app.getHttpServer())
        .post('/bookings')
        .send({
          connectorId: VALID_CONNECTOR_ID,
          startSlot: futureTime.toISOString(),
          slotCount: 2,
        });

      expect(res.status).toBe(HttpStatus.CREATED);
      expect(res.body.id).toBe('booking-1');
      expect(res.body.status).toBe('CONFIRMED');
    });

    it('should return 400 for invalid slotCount', async () => {
      const res = await request(app.getHttpServer())
        .post('/bookings')
        .send({
          connectorId: VALID_CONNECTOR_ID,
          startSlot: futureTime.toISOString(),
          slotCount: 10, // max is 8
        });

      expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    });
  });

  describe('GET /bookings/me', () => {
    it('should return paginated bookings', async () => {
      const bookings = [
        { id: 'b1', userId: 'test-user-1', status: 'CONFIRMED', startTime: now },
      ];
      mockPrismaService.booking.findMany.mockResolvedValue(bookings);
      mockPrismaService.booking.count.mockResolvedValue(1);

      const res = await request(app.getHttpServer())
        .get('/bookings/me')
        .query({ page: 1, limit: 10 });

      expect(res.status).toBe(HttpStatus.OK);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.meta.total).toBe(1);
    });
  });

  describe('DELETE /bookings/:id', () => {
    it('should cancel a booking and return 200', async () => {
      const booking = {
        id: 'b1',
        userId: 'test-user-1',
        status: 'CONFIRMED',
        connectorId: 'conn-1',
        stationId: 'station-1',
      };
      mockPrismaService.booking.findUnique.mockResolvedValue(booking);
      mockPrismaService.booking.update.mockResolvedValue({
        ...booking,
        status: 'CANCELLED',
      });

      const res = await request(app.getHttpServer())
        .delete('/bookings/b1');

      expect(res.status).toBe(HttpStatus.OK);
      expect(res.body.status).toBe('CANCELLED');
    });
  });

  describe('POST /waitlist', () => {
    it('should join waitlist and return 201', async () => {
      mockPrismaService.station.findUnique.mockResolvedValue({ id: VALID_STATION_ID });
      mockPrismaService.waitlistEntry.findFirst.mockResolvedValue(null);
      mockPrismaService.waitlistEntry.create.mockResolvedValue({
        id: 'wl-1',
        userId: 'test-user-1',
        stationId: VALID_STATION_ID,
        connectorType: null,
        position: 1,
        status: 'WAITING',
        notifiedAt: null,
        expiresAt: null,
        createdAt: now,
      });

      const res = await request(app.getHttpServer())
        .post('/waitlist')
        .send({ stationId: VALID_STATION_ID });

      expect(res.status).toBe(HttpStatus.CREATED);
      expect(res.body.position).toBe(1);
      expect(res.body.status).toBe('WAITING');
    });
  });

  describe('GET /waitlist/me', () => {
    it('should return user waitlist entries', async () => {
      const entries = [
        { id: 'wl-1', userId: 'test-user-1', stationId: 'station-1', status: 'WAITING', position: 1 },
      ];
      mockPrismaService.waitlistEntry.findMany.mockResolvedValue(entries);

      const res = await request(app.getHttpServer())
        .get('/waitlist/me');

      expect(res.status).toBe(HttpStatus.OK);
      expect(res.body).toHaveLength(1);
    });
  });

  describe('DELETE /waitlist/:id', () => {
    it('should leave waitlist and return 200', async () => {
      mockPrismaService.waitlistEntry.findUnique.mockResolvedValue({
        id: 'wl-1',
        userId: 'test-user-1',
        status: 'WAITING',
      });
      mockPrismaService.waitlistEntry.delete.mockResolvedValue({});

      const res = await request(app.getHttpServer())
        .delete('/waitlist/wl-1');

      expect(res.status).toBe(HttpStatus.OK);
      expect(res.body.deleted).toBe(true);
    });
  });
});
