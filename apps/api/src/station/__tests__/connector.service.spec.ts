import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { ConnectorService } from '../connector.service';
import { PrismaService } from '../../foundation/prisma';
import { DomainEventBus } from '../../foundation/events';
import { NotFoundError } from '../../foundation/http';

const mockPrismaService = {
  station: {
    findUnique: vi.fn(),
  },
  connector: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
};

const mockEventBus = {
  publish: vi.fn(),
  createEvent: vi.fn().mockReturnValue({
    id: 'evt-1',
    name: 'station.connector.updated',
    occurredAt: '2024-01-01T00:00:00.000Z',
    payload: {},
  }),
};

describe('ConnectorService', () => {
  let service: ConnectorService;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConnectorService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: DomainEventBus, useValue: mockEventBus },
      ],
    }).compile();

    service = module.get<ConnectorService>(ConnectorService);
  });

  describe('create', () => {
    const stationId = 'station-1';
    const dto = {
      connectorType: 'DC_CCS2' as const,
      powerKw: 50,
      pricingTier: 'DC_FAST' as const,
      status: 'AVAILABLE' as const,
      ocppConnectorId: 1,
      chargePointId: 'CP001',
    };

    it('should create a connector and return it', async () => {
      const createdConnector = {
        id: 'conn-1',
        stationId,
        ...dto,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.station.findUnique.mockResolvedValue({ id: stationId });
      mockPrismaService.connector.create.mockResolvedValue(createdConnector);

      const result = await service.create(stationId, dto);

      expect(result).toEqual(createdConnector);
      expect(mockPrismaService.connector.create).toHaveBeenCalledWith({
        data: {
          stationId,
          connectorType: dto.connectorType,
          powerKw: dto.powerKw,
          pricingTier: dto.pricingTier,
          status: dto.status,
          ocppConnectorId: dto.ocppConnectorId,
          chargePointId: dto.chargePointId,
        },
      });
    });

    it('should publish station.connector.updated event on create', async () => {
      const createdConnector = {
        id: 'conn-1',
        stationId,
        ...dto,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.station.findUnique.mockResolvedValue({ id: stationId });
      mockPrismaService.connector.create.mockResolvedValue(createdConnector);

      await service.create(stationId, dto);

      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'station.connector.updated',
        {
          connectorId: 'conn-1',
          stationId,
          status: 'AVAILABLE',
          action: 'created',
        },
      );
      expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    });

    it('should throw NotFoundError if station does not exist', async () => {
      mockPrismaService.station.findUnique.mockResolvedValue(null);

      await expect(service.create('non-existent', dto)).rejects.toThrow(
        NotFoundError,
      );
    });

    it('should default status to AVAILABLE when not provided', async () => {
      const dtoNoStatus = {
        connectorType: 'AC_TYPE_2' as const,
        powerKw: 22,
        pricingTier: 'AC_STANDARD' as const,
      };

      const createdConnector = {
        id: 'conn-2',
        stationId,
        ...dtoNoStatus,
        status: 'AVAILABLE',
        ocppConnectorId: null,
        chargePointId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.station.findUnique.mockResolvedValue({ id: stationId });
      mockPrismaService.connector.create.mockResolvedValue(createdConnector);

      await service.create(stationId, dtoNoStatus);

      expect(mockPrismaService.connector.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: 'AVAILABLE',
          ocppConnectorId: null,
          chargePointId: null,
        }),
      });
    });
  });

  describe('update', () => {
    const stationId = 'station-1';
    const connectorId = 'conn-1';

    it('should update connector and publish event with previousStatus', async () => {
      const existingConnector = {
        id: connectorId,
        stationId,
        connectorType: 'DC_CCS2',
        powerKw: 50,
        pricingTier: 'DC_FAST',
        status: 'AVAILABLE',
        ocppConnectorId: 1,
        chargePointId: 'CP001',
      };
      const updatedConnector = {
        ...existingConnector,
        status: 'MAINTENANCE',
      };

      mockPrismaService.connector.findFirst.mockResolvedValue(existingConnector);
      mockPrismaService.connector.update.mockResolvedValue(updatedConnector);

      const result = await service.update(stationId, connectorId, {
        status: 'MAINTENANCE',
      });

      expect(result).toEqual(updatedConnector);
      expect(mockPrismaService.connector.update).toHaveBeenCalledWith({
        where: { id: connectorId },
        data: { status: 'MAINTENANCE' },
      });
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'station.connector.updated',
        {
          connectorId,
          stationId,
          status: 'MAINTENANCE',
          previousStatus: 'AVAILABLE',
          action: 'updated',
        },
      );
      expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    });

    it('should throw NotFoundError if connector does not exist', async () => {
      mockPrismaService.connector.findFirst.mockResolvedValue(null);

      await expect(
        service.update(stationId, 'non-existent', { status: 'OFFLINE' }),
      ).rejects.toThrow(NotFoundError);
    });

    it('should throw NotFoundError if connector belongs to different station', async () => {
      mockPrismaService.connector.findFirst.mockResolvedValue(null);

      await expect(
        service.update('other-station', connectorId, { powerKw: 100 }),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('delete', () => {
    const stationId = 'station-1';
    const connectorId = 'conn-1';

    it('should delete connector and return { deleted: true }', async () => {
      mockPrismaService.connector.findFirst.mockResolvedValue({
        id: connectorId,
        stationId,
      });
      mockPrismaService.connector.delete.mockResolvedValue({});

      const result = await service.delete(stationId, connectorId);

      expect(result).toEqual({ deleted: true });
      expect(mockPrismaService.connector.delete).toHaveBeenCalledWith({
        where: { id: connectorId },
      });
    });

    it('should throw NotFoundError if connector does not exist', async () => {
      mockPrismaService.connector.findFirst.mockResolvedValue(null);

      await expect(
        service.delete(stationId, 'non-existent'),
      ).rejects.toThrow(NotFoundError);
    });

    it('should throw NotFoundError if connector belongs to different station', async () => {
      mockPrismaService.connector.findFirst.mockResolvedValue(null);

      await expect(
        service.delete('other-station', connectorId),
      ).rejects.toThrow(NotFoundError);
    });
  });
});
