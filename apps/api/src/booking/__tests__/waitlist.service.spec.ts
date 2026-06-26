import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { WaitlistService } from '../waitlist.service';
import { PrismaService } from '../../foundation/prisma';
import { DomainEventBus } from '../../foundation/events';
import { NotFoundError, ForbiddenError, ConflictError } from '../../foundation/http';

const mockPrismaService: any = {
  station: {
    findUnique: vi.fn(),
  },
  waitlistEntry: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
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

describe('WaitlistService', () => {
  let service: WaitlistService;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WaitlistService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: DomainEventBus, useValue: mockEventBus },
      ],
    }).compile();

    service = module.get<WaitlistService>(WaitlistService);
  });

  describe('join', () => {
    it('should create a waitlist entry with position 1 when queue is empty', async () => {
      mockPrismaService.station.findUnique.mockResolvedValue({ id: 'station-1' });
      mockPrismaService.waitlistEntry.findFirst.mockResolvedValue(null);
      mockPrismaService.waitlistEntry.create.mockResolvedValue({
        id: 'wl-1',
        userId: 'user-1',
        stationId: 'station-1',
        connectorType: null,
        position: 1,
        status: 'WAITING',
        notifiedAt: null,
        expiresAt: null,
        createdAt: new Date(),
      });

      const result = await service.join({ stationId: 'station-1' }, 'user-1');

      expect(result.position).toBe(1);
      expect(result.status).toBe('WAITING');
      expect(mockPrismaService.waitlistEntry.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          stationId: 'station-1',
          connectorType: null,
          position: 1,
          status: 'WAITING',
        },
      });
    });

    it('should calculate correct position when entries exist', async () => {
      mockPrismaService.station.findUnique.mockResolvedValue({ id: 'station-1' });
      mockPrismaService.waitlistEntry.findFirst.mockResolvedValue({ position: 3 });
      mockPrismaService.waitlistEntry.create.mockResolvedValue({
        id: 'wl-4',
        userId: 'user-2',
        stationId: 'station-1',
        connectorType: 'DC_CCS2',
        position: 4,
        status: 'WAITING',
        notifiedAt: null,
        expiresAt: null,
        createdAt: new Date(),
      });

      const result = await service.join(
        { stationId: 'station-1', connectorType: 'DC_CCS2' },
        'user-2',
      );

      expect(result.position).toBe(4);
    });

    it('should throw NotFoundError if station does not exist', async () => {
      mockPrismaService.station.findUnique.mockResolvedValue(null);

      await expect(
        service.join({ stationId: 'non-existent' }, 'user-1'),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('leave', () => {
    it('should delete entry when WAITING and owned by user', async () => {
      mockPrismaService.waitlistEntry.findUnique.mockResolvedValue({
        id: 'wl-1',
        userId: 'user-1',
        status: 'WAITING',
      });
      mockPrismaService.waitlistEntry.delete.mockResolvedValue({});

      const result = await service.leave('wl-1', 'user-1');

      expect(result).toEqual({ deleted: true });
      expect(mockPrismaService.waitlistEntry.delete).toHaveBeenCalledWith({
        where: { id: 'wl-1' },
      });
    });

    it('should throw NotFoundError if entry does not exist', async () => {
      mockPrismaService.waitlistEntry.findUnique.mockResolvedValue(null);

      await expect(service.leave('non-existent', 'user-1')).rejects.toThrow(
        NotFoundError,
      );
    });

    it('should throw ForbiddenError if entry belongs to another user', async () => {
      mockPrismaService.waitlistEntry.findUnique.mockResolvedValue({
        id: 'wl-1',
        userId: 'other-user',
        status: 'WAITING',
      });

      await expect(service.leave('wl-1', 'user-1')).rejects.toThrow(
        ForbiddenError,
      );
    });

    it('should throw ConflictError if entry is not in WAITING status', async () => {
      mockPrismaService.waitlistEntry.findUnique.mockResolvedValue({
        id: 'wl-1',
        userId: 'user-1',
        status: 'NOTIFIED',
      });

      await expect(service.leave('wl-1', 'user-1')).rejects.toThrow(
        ConflictError,
      );
    });
  });

  describe('handleConnectorUpdated', () => {
    it('should notify first WAITING entry when connector becomes AVAILABLE', async () => {
      const firstEntry = {
        id: 'wl-1',
        userId: 'user-1',
        stationId: 'station-1',
        position: 1,
        status: 'WAITING',
      };
      mockPrismaService.waitlistEntry.findFirst.mockResolvedValue(firstEntry);
      mockPrismaService.waitlistEntry.update.mockResolvedValue({
        ...firstEntry,
        status: 'NOTIFIED',
      });

      await service.handleConnectorUpdated({
        id: 'evt-1',
        name: 'station.connector.updated',
        occurredAt: new Date().toISOString(),
        payload: { stationId: 'station-1', status: 'AVAILABLE' },
      });

      expect(mockPrismaService.waitlistEntry.update).toHaveBeenCalledWith({
        where: { id: 'wl-1' },
        data: expect.objectContaining({
          status: 'NOTIFIED',
          notifiedAt: expect.any(Date),
          expiresAt: expect.any(Date),
        }),
      });
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'booking.waitlist.notify',
        expect.objectContaining({
          waitlistEntryId: 'wl-1',
          userId: 'user-1',
          stationId: 'station-1',
        }),
      );
      expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    });

    it('should do nothing when status is not AVAILABLE', async () => {
      await service.handleConnectorUpdated({
        id: 'evt-1',
        name: 'station.connector.updated',
        occurredAt: new Date().toISOString(),
        payload: { stationId: 'station-1', status: 'OCCUPIED' },
      });

      expect(mockPrismaService.waitlistEntry.findFirst).not.toHaveBeenCalled();
    });

    it('should do nothing when no WAITING entries exist', async () => {
      mockPrismaService.waitlistEntry.findFirst.mockResolvedValue(null);

      await service.handleConnectorUpdated({
        id: 'evt-1',
        name: 'station.connector.updated',
        occurredAt: new Date().toISOString(),
        payload: { stationId: 'station-1', status: 'AVAILABLE' },
      });

      expect(mockPrismaService.waitlistEntry.update).not.toHaveBeenCalled();
      expect(mockEventBus.publish).not.toHaveBeenCalled();
    });
  });

  describe('notifyNext', () => {
    it('should notify next WAITING entry for station', async () => {
      const nextEntry = {
        id: 'wl-2',
        userId: 'user-2',
        stationId: 'station-1',
        position: 2,
        status: 'WAITING',
      };
      mockPrismaService.waitlistEntry.findFirst.mockResolvedValue(nextEntry);
      mockPrismaService.waitlistEntry.update.mockResolvedValue({
        ...nextEntry,
        status: 'NOTIFIED',
      });

      await service.notifyNext('station-1');

      expect(mockPrismaService.waitlistEntry.update).toHaveBeenCalledWith({
        where: { id: 'wl-2' },
        data: expect.objectContaining({ status: 'NOTIFIED' }),
      });
      expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    });

    it('should do nothing when no more WAITING entries', async () => {
      mockPrismaService.waitlistEntry.findFirst.mockResolvedValue(null);

      await service.notifyNext('station-1');

      expect(mockPrismaService.waitlistEntry.update).not.toHaveBeenCalled();
      expect(mockEventBus.publish).not.toHaveBeenCalled();
    });
  });
});
