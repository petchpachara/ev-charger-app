import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { OcppStatusListener } from '../ocpp-status.listener';
import { PrismaService } from '../../foundation/prisma';
import { DomainEventBus } from '../../foundation/events';
import { DomainEvent } from '../../foundation/events';

const mockPrismaService = {
  connector: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
};

const mockEventBus = {
  publish: vi.fn(),
  createEvent: vi.fn().mockImplementation((name, payload, correlationId) => ({
    id: 'evt-generated',
    name,
    occurredAt: '2024-01-01T00:00:00.000Z',
    payload,
    correlationId,
  })),
};

describe('OcppStatusListener', () => {
  let listener: OcppStatusListener;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OcppStatusListener,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: DomainEventBus, useValue: mockEventBus },
      ],
    }).compile();

    listener = module.get<OcppStatusListener>(OcppStatusListener);
  });

  describe('handleStatusChanged', () => {
    it('should update connector status and publish station.connector.updated event', async () => {
      const existingConnector = {
        id: 'conn-1',
        stationId: 'station-1',
        status: 'AVAILABLE',
      };

      mockPrismaService.connector.findUnique.mockResolvedValue(existingConnector);
      mockPrismaService.connector.update.mockResolvedValue({
        ...existingConnector,
        status: 'OCCUPIED',
      });

      const event: DomainEvent = {
        id: 'evt-incoming',
        name: 'station.connector.statusChanged',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: { connectorId: 'conn-1', status: 'OCCUPIED' },
        correlationId: 'corr-123',
      };

      await listener.handleStatusChanged(event);

      expect(mockPrismaService.connector.findUnique).toHaveBeenCalledWith({
        where: { id: 'conn-1' },
      });
      expect(mockPrismaService.connector.update).toHaveBeenCalledWith({
        where: { id: 'conn-1' },
        data: { status: 'OCCUPIED' },
      });
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'station.connector.updated',
        {
          connectorId: 'conn-1',
          stationId: 'station-1',
          status: 'OCCUPIED',
          previousStatus: 'AVAILABLE',
          action: 'ocpp_status_change',
        },
        'corr-123',
      );
      expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    });

    it('should do nothing if connector is not found', async () => {
      mockPrismaService.connector.findUnique.mockResolvedValue(null);

      const event: DomainEvent = {
        id: 'evt-incoming',
        name: 'station.connector.statusChanged',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: { connectorId: 'non-existent', status: 'FAULTED' },
      };

      await listener.handleStatusChanged(event);

      expect(mockPrismaService.connector.update).not.toHaveBeenCalled();
      expect(mockEventBus.publish).not.toHaveBeenCalled();
    });

    it('should skip processing for invalid status value', async () => {
      const event: DomainEvent = {
        id: 'evt-incoming',
        name: 'station.connector.statusChanged',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: { connectorId: 'conn-1', status: 'INVALID_STATUS' },
      };

      await listener.handleStatusChanged(event);

      expect(mockPrismaService.connector.findUnique).not.toHaveBeenCalled();
      expect(mockPrismaService.connector.update).not.toHaveBeenCalled();
      expect(mockEventBus.publish).not.toHaveBeenCalled();
    });

    it('should skip processing when connectorId is missing', async () => {
      const event: DomainEvent = {
        id: 'evt-incoming',
        name: 'station.connector.statusChanged',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: { status: 'AVAILABLE' },
      };

      await listener.handleStatusChanged(event);

      expect(mockPrismaService.connector.findUnique).not.toHaveBeenCalled();
      expect(mockEventBus.publish).not.toHaveBeenCalled();
    });
  });

  describe('handleOffline', () => {
    it('should mark connector as OFFLINE and publish event', async () => {
      const existingConnector = {
        id: 'conn-2',
        stationId: 'station-2',
        status: 'AVAILABLE',
      };

      mockPrismaService.connector.findUnique.mockResolvedValue(existingConnector);
      mockPrismaService.connector.update.mockResolvedValue({
        ...existingConnector,
        status: 'OFFLINE',
      });

      const event: DomainEvent = {
        id: 'evt-offline',
        name: 'station.connector.offline',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: { connectorId: 'conn-2' },
        correlationId: 'corr-456',
      };

      await listener.handleOffline(event);

      expect(mockPrismaService.connector.update).toHaveBeenCalledWith({
        where: { id: 'conn-2' },
        data: { status: 'OFFLINE' },
      });
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'station.connector.updated',
        {
          connectorId: 'conn-2',
          stationId: 'station-2',
          status: 'OFFLINE',
          previousStatus: 'AVAILABLE',
          action: 'ocpp_offline',
        },
        'corr-456',
      );
      expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    });

    it('should do nothing if connector is not found', async () => {
      mockPrismaService.connector.findUnique.mockResolvedValue(null);

      const event: DomainEvent = {
        id: 'evt-offline',
        name: 'station.connector.offline',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: { connectorId: 'non-existent' },
      };

      await listener.handleOffline(event);

      expect(mockPrismaService.connector.update).not.toHaveBeenCalled();
      expect(mockEventBus.publish).not.toHaveBeenCalled();
    });

    it('should skip processing when connectorId is missing', async () => {
      const event: DomainEvent = {
        id: 'evt-offline',
        name: 'station.connector.offline',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: {},
      };

      await listener.handleOffline(event);

      expect(mockPrismaService.connector.findUnique).not.toHaveBeenCalled();
      expect(mockEventBus.publish).not.toHaveBeenCalled();
    });
  });

  describe('handleAvailable', () => {
    it('should mark connector as AVAILABLE and publish event', async () => {
      const existingConnector = {
        id: 'conn-3',
        stationId: 'station-3',
        status: 'OFFLINE',
      };

      mockPrismaService.connector.findUnique.mockResolvedValue(existingConnector);
      mockPrismaService.connector.update.mockResolvedValue({
        ...existingConnector,
        status: 'AVAILABLE',
      });

      const event: DomainEvent = {
        id: 'evt-available',
        name: 'station.connector.available',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: { connectorId: 'conn-3' },
        correlationId: 'corr-789',
      };

      await listener.handleAvailable(event);

      expect(mockPrismaService.connector.update).toHaveBeenCalledWith({
        where: { id: 'conn-3' },
        data: { status: 'AVAILABLE' },
      });
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'station.connector.updated',
        {
          connectorId: 'conn-3',
          stationId: 'station-3',
          status: 'AVAILABLE',
          previousStatus: 'OFFLINE',
          action: 'ocpp_available',
        },
        'corr-789',
      );
      expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    });

    it('should do nothing if connector is not found', async () => {
      mockPrismaService.connector.findUnique.mockResolvedValue(null);

      const event: DomainEvent = {
        id: 'evt-available',
        name: 'station.connector.available',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: { connectorId: 'non-existent' },
      };

      await listener.handleAvailable(event);

      expect(mockPrismaService.connector.update).not.toHaveBeenCalled();
      expect(mockEventBus.publish).not.toHaveBeenCalled();
    });

    it('should skip processing when connectorId is missing', async () => {
      const event: DomainEvent = {
        id: 'evt-available',
        name: 'station.connector.available',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: {},
      };

      await listener.handleAvailable(event);

      expect(mockPrismaService.connector.findUnique).not.toHaveBeenCalled();
      expect(mockEventBus.publish).not.toHaveBeenCalled();
    });
  });
});
