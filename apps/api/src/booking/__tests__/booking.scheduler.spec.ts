import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { BookingScheduler } from '../booking.scheduler';
import { PrismaService } from '../../foundation/prisma';
import { DomainEventBus } from '../../foundation/events';
import { WaitlistService } from '../waitlist.service';

const mockPrismaService: any = {
  booking: {
    findMany: vi.fn(),
    update: vi.fn(),
  },
  waitlistEntry: {
    findMany: vi.fn(),
    update: vi.fn(),
  },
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

const mockWaitlistService = {
  notifyNext: vi.fn(),
};

describe('BookingScheduler', () => {
  let scheduler: BookingScheduler;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingScheduler,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: DomainEventBus, useValue: mockEventBus },
        { provide: WaitlistService, useValue: mockWaitlistService },
      ],
    }).compile();

    scheduler = module.get<BookingScheduler>(BookingScheduler);
  });

  describe('handleGracePeriodExpiry', () => {
    it('should mark expired CONFIRMED bookings as CANCELLED_NO_SHOW', async () => {
      const expiredBookings = [
        {
          id: 'b1',
          userId: 'user-1',
          connectorId: 'conn-1',
          stationId: 'station-1',
          status: 'CONFIRMED',
          gracePeriodEnd: new Date(Date.now() - 60 * 1000),
        },
        {
          id: 'b2',
          userId: 'user-2',
          connectorId: 'conn-2',
          stationId: 'station-2',
          status: 'CONFIRMED',
          gracePeriodEnd: new Date(Date.now() - 120 * 1000),
        },
      ];

      mockPrismaService.booking.findMany.mockResolvedValue(expiredBookings);
      mockPrismaService.booking.update.mockResolvedValue({});
      mockPrismaService.waitlistEntry.findMany.mockResolvedValue([]);

      await scheduler.handleGracePeriodExpiry();

      expect(mockPrismaService.booking.update).toHaveBeenCalledTimes(2);
      expect(mockPrismaService.booking.update).toHaveBeenCalledWith({
        where: { id: 'b1' },
        data: { status: 'CANCELLED_NO_SHOW' },
      });
      expect(mockPrismaService.booking.update).toHaveBeenCalledWith({
        where: { id: 'b2' },
        data: { status: 'CANCELLED_NO_SHOW' },
      });

      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'booking.booking.expired',
        expect.objectContaining({ bookingId: 'b1' }),
      );
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'booking.booking.expired',
        expect.objectContaining({ bookingId: 'b2' }),
      );
      expect(mockEventBus.publish).toHaveBeenCalledTimes(2);
    });

    it('should do nothing when no expired bookings found', async () => {
      mockPrismaService.booking.findMany.mockResolvedValue([]);
      mockPrismaService.waitlistEntry.findMany.mockResolvedValue([]);

      await scheduler.handleGracePeriodExpiry();

      expect(mockPrismaService.booking.update).not.toHaveBeenCalled();
      expect(mockEventBus.publish).not.toHaveBeenCalled();
    });

    it('should expire NOTIFIED waitlist entries and notify next', async () => {
      mockPrismaService.booking.findMany.mockResolvedValue([]);

      const expiredEntries = [
        {
          id: 'wl-1',
          userId: 'user-1',
          stationId: 'station-1',
          status: 'NOTIFIED',
          expiresAt: new Date(Date.now() - 60 * 1000),
        },
      ];
      mockPrismaService.waitlistEntry.findMany.mockResolvedValue(expiredEntries);
      mockPrismaService.waitlistEntry.update.mockResolvedValue({});

      await scheduler.handleGracePeriodExpiry();

      expect(mockPrismaService.waitlistEntry.update).toHaveBeenCalledWith({
        where: { id: 'wl-1' },
        data: { status: 'EXPIRED' },
      });
      expect(mockWaitlistService.notifyNext).toHaveBeenCalledWith('station-1');
    });

    it('should handle both expired bookings and waitlist entries', async () => {
      const expiredBookings = [
        {
          id: 'b1',
          userId: 'user-1',
          connectorId: 'conn-1',
          stationId: 'station-1',
          status: 'CONFIRMED',
          gracePeriodEnd: new Date(Date.now() - 60 * 1000),
        },
      ];
      const expiredEntries = [
        {
          id: 'wl-1',
          userId: 'user-2',
          stationId: 'station-2',
          status: 'NOTIFIED',
          expiresAt: new Date(Date.now() - 30 * 1000),
        },
      ];

      mockPrismaService.booking.findMany.mockResolvedValue(expiredBookings);
      mockPrismaService.booking.update.mockResolvedValue({});
      mockPrismaService.waitlistEntry.findMany.mockResolvedValue(expiredEntries);
      mockPrismaService.waitlistEntry.update.mockResolvedValue({});

      await scheduler.handleGracePeriodExpiry();

      expect(mockPrismaService.booking.update).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.waitlistEntry.update).toHaveBeenCalledTimes(1);
      expect(mockWaitlistService.notifyNext).toHaveBeenCalledWith('station-2');
      expect(mockEventBus.publish).toHaveBeenCalledTimes(1); // only booking expired event
    });
  });
});
