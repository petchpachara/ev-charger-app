import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { BookingService } from '../booking.service';
import { PrismaService } from '../../foundation/prisma';
import { DomainEventBus } from '../../foundation/events';
import { ConflictError, NotFoundError, ValidationError, ForbiddenError } from '../../foundation/http';

const mockPrismaService: any = {
  connector: {
    findUnique: vi.fn(),
  },
  booking: {
    count: vi.fn(),
    create: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  $queryRaw: vi.fn(),
  withTransaction: vi.fn().mockImplementation(async (fn: Function) => {
    const mockTx: any = {
      $queryRaw: mockPrismaService.$queryRaw,
      booking: mockPrismaService.booking,
    };
    return fn(mockTx);
  }),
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

describe('BookingService', () => {
  let service: BookingService;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: DomainEventBus, useValue: mockEventBus },
      ],
    }).compile();

    service = module.get<BookingService>(BookingService);
  });

  describe('create', () => {
    const now = new Date();
    // Create a startSlot that is 1 hour in the future, aligned to 30min
    const futureTime = new Date(now.getTime() + 60 * 60 * 1000);
    futureTime.setMinutes(futureTime.getMinutes() >= 30 ? 30 : 0, 0, 0);
    if (futureTime <= now) {
      futureTime.setMinutes(futureTime.getMinutes() + 30);
    }
    const validStartSlot = futureTime.toISOString();

    const validDto = {
      connectorId: 'conn-uuid-1',
      startSlot: validStartSlot,
      slotCount: 2,
    };

    const mockConnector = {
      id: 'conn-uuid-1',
      stationId: 'station-uuid-1',
      connectorType: 'DC_CCS2',
      powerKw: 50,
      status: 'AVAILABLE',
    };

    it('should create a booking successfully', async () => {
      mockPrismaService.connector.findUnique.mockResolvedValue(mockConnector);
      mockPrismaService.booking.count.mockResolvedValue(0);
      mockPrismaService.$queryRaw.mockResolvedValue([]);
      mockPrismaService.booking.create.mockResolvedValue({
        id: 'booking-1',
        userId: 'user-1',
        connectorId: 'conn-uuid-1',
        stationId: 'station-uuid-1',
        startTime: futureTime,
        endTime: new Date(futureTime.getTime() + 60 * 60 * 1000),
        status: 'CONFIRMED',
        gracePeriodEnd: new Date(futureTime.getTime() + 15 * 60 * 1000),
        createdAt: now,
        updatedAt: now,
      });

      const result = await service.create(validDto, 'user-1');

      expect(result.id).toBe('booking-1');
      expect(result.status).toBe('CONFIRMED');
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'booking.booking.created',
        expect.objectContaining({ bookingId: 'booking-1', userId: 'user-1' }),
      );
      expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    });

    it('should reject if startSlot is not aligned to 30min', async () => {
      const misaligned = new Date(futureTime.getTime() + 5 * 60 * 1000); // +5min off
      const dto = { ...validDto, startSlot: misaligned.toISOString() };

      await expect(service.create(dto, 'user-1')).rejects.toThrow(ValidationError);
      await expect(service.create(dto, 'user-1')).rejects.toThrow(
        'startSlot must be aligned to 30-minute boundary',
      );
    });

    it('should reject if startSlot is more than 24h ahead', async () => {
      const tooFar = new Date(now.getTime() + 25 * 60 * 60 * 1000);
      tooFar.setMinutes(30, 0, 0);
      const dto = { ...validDto, startSlot: tooFar.toISOString() };

      await expect(service.create(dto, 'user-1')).rejects.toThrow(ValidationError);
      await expect(service.create(dto, 'user-1')).rejects.toThrow(
        'Cannot book more than 24 hours in advance',
      );
    });

    it('should reject if startSlot is in the past', async () => {
      const past = new Date(now.getTime() - 60 * 60 * 1000);
      past.setMinutes(0, 0, 0);
      const dto = { ...validDto, startSlot: past.toISOString() };

      await expect(service.create(dto, 'user-1')).rejects.toThrow(ValidationError);
      await expect(service.create(dto, 'user-1')).rejects.toThrow(
        'startSlot must be in the future',
      );
    });

    it('should reject if connector not found', async () => {
      mockPrismaService.connector.findUnique.mockResolvedValue(null);

      await expect(service.create(validDto, 'user-1')).rejects.toThrow(NotFoundError);
    });

    it('should reject if user has >= 2 confirmed bookings (anti-hoarding)', async () => {
      mockPrismaService.connector.findUnique.mockResolvedValue(mockConnector);
      mockPrismaService.booking.count.mockResolvedValue(2);

      await expect(service.create(validDto, 'user-1')).rejects.toThrow(ConflictError);
      await expect(service.create(validDto, 'user-1')).rejects.toThrow(
        'Maximum 2 active bookings allowed',
      );
    });

    it('should reject if time slot overlaps', async () => {
      mockPrismaService.connector.findUnique.mockResolvedValue(mockConnector);
      mockPrismaService.booking.count.mockResolvedValue(0);
      mockPrismaService.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);

      await expect(service.create(validDto, 'user-1')).rejects.toThrow(ConflictError);
      await expect(service.create(validDto, 'user-1')).rejects.toThrow(
        'Time slot already booked',
      );
    });
  });

  describe('listUserBookings', () => {
    it('should return paginated bookings ordered by startTime desc', async () => {
      const bookings = [
        { id: 'b1', startTime: new Date(), status: 'CONFIRMED' },
        { id: 'b2', startTime: new Date(), status: 'COMPLETED' },
      ];
      mockPrismaService.booking.findMany.mockResolvedValue(bookings);
      mockPrismaService.booking.count.mockResolvedValue(2);

      const result = await service.listUserBookings('user-1', 1, 20);

      expect(result.items).toHaveLength(2);
      expect(result.meta).toEqual({
        total: 2,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
      expect(mockPrismaService.booking.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        orderBy: { startTime: 'desc' },
        skip: 0,
        take: 20,
      });
    });

    it('should handle page 2 offset', async () => {
      mockPrismaService.booking.findMany.mockResolvedValue([]);
      mockPrismaService.booking.count.mockResolvedValue(30);

      const result = await service.listUserBookings('user-1', 2, 10);

      expect(result.meta.totalPages).toBe(3);
      expect(mockPrismaService.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 10, take: 10 }),
      );
    });
  });

  describe('cancel', () => {
    it('should cancel a CONFIRMED booking', async () => {
      const booking = {
        id: 'b1',
        userId: 'user-1',
        status: 'CONFIRMED',
        connectorId: 'conn-1',
        stationId: 'station-1',
      };
      mockPrismaService.booking.findUnique.mockResolvedValue(booking);
      mockPrismaService.booking.update.mockResolvedValue({
        ...booking,
        status: 'CANCELLED',
      });

      const result = await service.cancel('b1', 'user-1');

      expect(result.status).toBe('CANCELLED');
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'booking.booking.cancelled',
        expect.objectContaining({ bookingId: 'b1', userId: 'user-1' }),
      );
    });

    it('should throw NotFoundError if booking does not exist', async () => {
      mockPrismaService.booking.findUnique.mockResolvedValue(null);

      await expect(service.cancel('non-existent', 'user-1')).rejects.toThrow(
        NotFoundError,
      );
    });

    it('should throw ForbiddenError if booking belongs to another user', async () => {
      mockPrismaService.booking.findUnique.mockResolvedValue({
        id: 'b1',
        userId: 'other-user',
        status: 'CONFIRMED',
      });

      await expect(service.cancel('b1', 'user-1')).rejects.toThrow(
        ForbiddenError,
      );
    });

    it('should throw ConflictError if booking is not CONFIRMED', async () => {
      mockPrismaService.booking.findUnique.mockResolvedValue({
        id: 'b1',
        userId: 'user-1',
        status: 'ACTIVE',
      });

      await expect(service.cancel('b1', 'user-1')).rejects.toThrow(
        ConflictError,
      );
    });
  });
});
