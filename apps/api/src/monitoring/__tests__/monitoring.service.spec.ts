import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { MonitoringService } from '../monitoring.service';
import { AlertService } from '../alert.service';
import { PrismaService } from '../../foundation/prisma';
import { NotFoundError, ForbiddenError } from '../../foundation/http';
import type { DomainEvent } from '../../foundation/events';

const mockPrismaService: any = {
  operatorStation: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
  },
  station: {
    findMany: vi.fn(),
  },
  alert: {
    create: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
  },
};

describe('MonitoringService', () => {
  let service: MonitoringService;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MonitoringService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<MonitoringService>(MonitoringService);
  });

  describe('getDashboard', () => {
    it('should return empty stations when operator has no stations', async () => {
      mockPrismaService.operatorStation.findMany.mockResolvedValue([]);

      const result = await service.getDashboard('operator-1');

      expect(result).toEqual({ stations: [] });
    });

    it('should return stations with connectors for operator', async () => {
      mockPrismaService.operatorStation.findMany.mockResolvedValue([
        { stationId: 'st-1' },
        { stationId: 'st-2' },
      ]);
      mockPrismaService.station.findMany.mockResolvedValue([
        {
          id: 'st-1',
          name: 'Station Alpha',
          connectors: [
            { id: 'conn-1', connectorType: 'DC_CCS2', powerKw: 50, status: 'AVAILABLE' },
            { id: 'conn-2', connectorType: 'AC_TYPE_2', powerKw: 22, status: 'OCCUPIED' },
          ],
        },
        {
          id: 'st-2',
          name: 'Station Beta',
          connectors: [
            { id: 'conn-3', connectorType: 'DC_CHADEMO', powerKw: 50, status: 'OFFLINE' },
          ],
        },
      ]);

      const result = await service.getDashboard('operator-1');

      expect(result.stations).toHaveLength(2);
      expect(result.stations[0].id).toBe('st-1');
      expect(result.stations[0].name).toBe('Station Alpha');
      expect(result.stations[0].connectors).toHaveLength(2);
      expect(result.stations[1].connectors[0].status).toBe('OFFLINE');
    });

    it('should query stations using operator station IDs', async () => {
      mockPrismaService.operatorStation.findMany.mockResolvedValue([
        { stationId: 'st-1' },
      ]);
      mockPrismaService.station.findMany.mockResolvedValue([]);

      await service.getDashboard('operator-1');

      expect(mockPrismaService.station.findMany).toHaveBeenCalledWith({
        where: { id: { in: ['st-1'] } },
        include: { connectors: true },
      });
    });
  });

  describe('getStats', () => {
    it('should return zero stats when operator has no stations', async () => {
      mockPrismaService.operatorStation.findMany.mockResolvedValue([]);

      const result = await service.getStats('operator-1');

      expect(result).toEqual({
        total: 0,
        available: 0,
        occupied: 0,
        offline: 0,
        faulted: 0,
        maintenance: 0,
      });
    });

    it('should count connector statuses correctly', async () => {
      mockPrismaService.operatorStation.findMany.mockResolvedValue([
        { stationId: 'st-1' },
      ]);
      mockPrismaService.station.findMany.mockResolvedValue([
        {
          id: 'st-1',
          connectors: [
            { id: 'c1', status: 'AVAILABLE' },
            { id: 'c2', status: 'AVAILABLE' },
            { id: 'c3', status: 'OCCUPIED' },
            { id: 'c4', status: 'OFFLINE' },
            { id: 'c5', status: 'FAULTED' },
            { id: 'c6', status: 'MAINTENANCE' },
          ],
        },
      ]);

      const result = await service.getStats('operator-1');

      expect(result).toEqual({
        total: 6,
        available: 2,
        occupied: 1,
        offline: 1,
        faulted: 1,
        maintenance: 1,
      });
    });

    it('should aggregate connectors across multiple stations', async () => {
      mockPrismaService.operatorStation.findMany.mockResolvedValue([
        { stationId: 'st-1' },
        { stationId: 'st-2' },
      ]);
      mockPrismaService.station.findMany.mockResolvedValue([
        {
          id: 'st-1',
          connectors: [
            { id: 'c1', status: 'AVAILABLE' },
          ],
        },
        {
          id: 'st-2',
          connectors: [
            { id: 'c2', status: 'OCCUPIED' },
            { id: 'c3', status: 'AVAILABLE' },
          ],
        },
      ]);

      const result = await service.getStats('operator-1');

      expect(result.total).toBe(3);
      expect(result.available).toBe(2);
      expect(result.occupied).toBe(1);
    });
  });
});

describe('AlertService', () => {
  let service: AlertService;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AlertService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<AlertService>(AlertService);
  });

  describe('handleConnectorUpdate', () => {
    it('should create alert when connector goes OFFLINE', async () => {
      const event: DomainEvent = {
        id: 'evt-1',
        name: 'station.connector.updated',
        occurredAt: new Date().toISOString(),
        payload: { connectorId: 'conn-abc12345-rest', stationId: 'st-1', status: 'OFFLINE' },
      };

      mockPrismaService.operatorStation.findFirst.mockResolvedValue({
        userId: 'operator-1',
        stationId: 'st-1',
      });
      mockPrismaService.alert.create.mockResolvedValue({});

      await service.handleConnectorUpdate(event);

      expect(mockPrismaService.alert.create).toHaveBeenCalledWith({
        data: {
          stationId: 'st-1',
          connectorId: 'conn-abc12345-rest',
          operatorId: 'operator-1',
          type: 'OFFLINE',
          message: 'Connector conn-abc is OFFLINE',
          status: 'ACTIVE',
        },
      });
    });

    it('should create alert when connector goes FAULTED', async () => {
      const event: DomainEvent = {
        id: 'evt-2',
        name: 'station.connector.updated',
        occurredAt: new Date().toISOString(),
        payload: { connectorId: 'conn-xyz99999-rest', stationId: 'st-2', status: 'FAULTED' },
      };

      mockPrismaService.operatorStation.findFirst.mockResolvedValue({
        userId: 'operator-2',
        stationId: 'st-2',
      });
      mockPrismaService.alert.create.mockResolvedValue({});

      await service.handleConnectorUpdate(event);

      expect(mockPrismaService.alert.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: 'FAULTED',
          operatorId: 'operator-2',
        }),
      });
    });

    it('should not create alert for AVAILABLE status', async () => {
      const event: DomainEvent = {
        id: 'evt-3',
        name: 'station.connector.updated',
        occurredAt: new Date().toISOString(),
        payload: { connectorId: 'conn-1', stationId: 'st-1', status: 'AVAILABLE' },
      };

      await service.handleConnectorUpdate(event);

      expect(mockPrismaService.operatorStation.findFirst).not.toHaveBeenCalled();
      expect(mockPrismaService.alert.create).not.toHaveBeenCalled();
    });

    it('should not create alert for OCCUPIED status', async () => {
      const event: DomainEvent = {
        id: 'evt-4',
        name: 'station.connector.updated',
        occurredAt: new Date().toISOString(),
        payload: { connectorId: 'conn-1', stationId: 'st-1', status: 'OCCUPIED' },
      };

      await service.handleConnectorUpdate(event);

      expect(mockPrismaService.alert.create).not.toHaveBeenCalled();
    });

    it('should not create alert if no operator found for station', async () => {
      const event: DomainEvent = {
        id: 'evt-5',
        name: 'station.connector.updated',
        occurredAt: new Date().toISOString(),
        payload: { connectorId: 'conn-1', stationId: 'st-orphan', status: 'OFFLINE' },
      };

      mockPrismaService.operatorStation.findFirst.mockResolvedValue(null);

      await service.handleConnectorUpdate(event);

      expect(mockPrismaService.alert.create).not.toHaveBeenCalled();
    });
  });

  describe('findAlerts', () => {
    it('should return paginated alerts for operator', async () => {
      const now = new Date();
      mockPrismaService.alert.findMany.mockResolvedValue([
        {
          id: 'alert-1',
          stationId: 'st-1',
          connectorId: 'conn-1',
          operatorId: 'operator-1',
          type: 'OFFLINE',
          message: 'Connector conn-1 is OFFLINE',
          status: 'ACTIVE',
          acknowledgedAt: null,
          resolvedAt: null,
          createdAt: now,
        },
      ]);
      mockPrismaService.alert.count.mockResolvedValue(1);

      const result = await service.findAlerts('operator-1', { page: 1, limit: 20 });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].id).toBe('alert-1');
      expect(result.items[0].type).toBe('OFFLINE');
      expect(result.meta.total).toBe(1);
      expect(result.meta.page).toBe(1);
    });

    it('should order alerts by createdAt descending', async () => {
      mockPrismaService.alert.findMany.mockResolvedValue([]);
      mockPrismaService.alert.count.mockResolvedValue(0);

      await service.findAlerts('operator-1', { page: 1, limit: 20 });

      expect(mockPrismaService.alert.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { createdAt: 'desc' },
        }),
      );
    });

    it('should apply correct skip/take for pagination', async () => {
      mockPrismaService.alert.findMany.mockResolvedValue([]);
      mockPrismaService.alert.count.mockResolvedValue(50);

      const result = await service.findAlerts('operator-1', { page: 3, limit: 10 });

      expect(mockPrismaService.alert.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 20, take: 10 }),
      );
      expect(result.meta.totalPages).toBe(5);
    });
  });

  describe('acknowledge', () => {
    it('should update alert status to ACKNOWLEDGED', async () => {
      mockPrismaService.alert.findUnique.mockResolvedValue({
        id: 'alert-1',
        operatorId: 'operator-1',
        status: 'ACTIVE',
      });
      mockPrismaService.alert.update.mockResolvedValue({});

      await service.acknowledge('alert-1', 'operator-1');

      expect(mockPrismaService.alert.update).toHaveBeenCalledWith({
        where: { id: 'alert-1' },
        data: {
          status: 'ACKNOWLEDGED',
          acknowledgedAt: expect.any(Date),
        },
      });
    });

    it('should throw NotFoundError when alert does not exist', async () => {
      mockPrismaService.alert.findUnique.mockResolvedValue(null);

      await expect(
        service.acknowledge('non-existent', 'operator-1'),
      ).rejects.toThrow(NotFoundError);
    });

    it('should throw ForbiddenError when alert belongs to another operator', async () => {
      mockPrismaService.alert.findUnique.mockResolvedValue({
        id: 'alert-1',
        operatorId: 'operator-2',
        status: 'ACTIVE',
      });

      await expect(
        service.acknowledge('alert-1', 'operator-1'),
      ).rejects.toThrow(ForbiddenError);
    });
  });
});
