import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { StationService } from '../station.service';
import { PrismaService } from '../../foundation/prisma';
import { DomainEventBus } from '../../foundation/events';
import { NotFoundError } from '../../foundation/http';

const mockPrismaService: any = {
  station: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  connector: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  operatorStation: { create: vi.fn(), findFirst: vi.fn() },
  $queryRaw: vi.fn(),
  $executeRaw: vi.fn(),
  withTransaction: vi.fn().mockImplementation(async (fn: Function) => {
    // Simulate transaction by calling fn with a mock tx client
    const mockTx: any = {
      $queryRaw: mockPrismaService.$queryRaw,
      operatorStation: mockPrismaService.operatorStation,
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

describe('StationService', () => {
  let service: StationService;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StationService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: DomainEventBus, useValue: mockEventBus },
      ],
    }).compile();

    service = module.get<StationService>(StationService);
  });

  describe('create', () => {
    const dto = {
      name: 'Station Alpha',
      latitude: 13.7563,
      longitude: 100.5018,
      address: '123 Bangkok St',
      operatingHoursStart: '08:00',
      operatingHoursEnd: '22:00',
      facilities: ['wifi', 'parking'],
    };
    const operatorId = 'operator-uuid-1';

    it('should call $queryRaw with correct PostGIS params', async () => {
      mockPrismaService.$queryRaw.mockResolvedValue([{ id: 'station-1' }]);
      mockPrismaService.operatorStation.create.mockResolvedValue({});
      mockPrismaService.station.findUnique.mockResolvedValue({
        id: 'station-1',
        name: dto.name,
        latitude: dto.latitude,
        longitude: dto.longitude,
        address: dto.address,
        operatingHoursStart: dto.operatingHoursStart,
        operatingHoursEnd: dto.operatingHoursEnd,
        facilities: dto.facilities,
        isActive: true,
        operatorId,
        connectors: [],
        _count: { connectors: 0 },
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await service.create(dto, operatorId);

      expect(mockPrismaService.withTransaction).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('should create OperatorStation link', async () => {
      mockPrismaService.$queryRaw.mockResolvedValue([{ id: 'station-1' }]);
      mockPrismaService.operatorStation.create.mockResolvedValue({});
      mockPrismaService.station.findUnique.mockResolvedValue({
        id: 'station-1',
        name: dto.name,
        latitude: dto.latitude,
        longitude: dto.longitude,
        address: dto.address,
        operatingHoursStart: dto.operatingHoursStart,
        operatingHoursEnd: dto.operatingHoursEnd,
        facilities: dto.facilities,
        isActive: true,
        operatorId,
        connectors: [],
        _count: { connectors: 0 },
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await service.create(dto, operatorId);

      expect(mockPrismaService.operatorStation.create).toHaveBeenCalledWith({
        data: { userId: operatorId, stationId: 'station-1' },
      });
    });

    it('should publish station.station.registered event', async () => {
      mockPrismaService.$queryRaw.mockResolvedValue([{ id: 'station-1' }]);
      mockPrismaService.operatorStation.create.mockResolvedValue({});
      mockPrismaService.station.findUnique.mockResolvedValue({
        id: 'station-1',
        name: dto.name,
        latitude: dto.latitude,
        longitude: dto.longitude,
        address: dto.address,
        operatingHoursStart: dto.operatingHoursStart,
        operatingHoursEnd: dto.operatingHoursEnd,
        facilities: dto.facilities,
        isActive: true,
        operatorId,
        connectors: [],
        _count: { connectors: 0 },
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await service.create(dto, operatorId);

      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'station.station.registered',
        { stationId: 'station-1', name: dto.name, operatorId },
      );
      expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    });

    it('should return station detail after creation', async () => {
      const stationData = {
        id: 'station-1',
        name: dto.name,
        latitude: dto.latitude,
        longitude: dto.longitude,
        address: dto.address,
        operatingHoursStart: dto.operatingHoursStart,
        operatingHoursEnd: dto.operatingHoursEnd,
        facilities: dto.facilities,
        isActive: true,
        operatorId,
        connectors: [],
        _count: { connectors: 0 },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.$queryRaw.mockResolvedValue([{ id: 'station-1' }]);
      mockPrismaService.operatorStation.create.mockResolvedValue({});
      mockPrismaService.station.findUnique.mockResolvedValue(stationData);

      const result = await service.create(dto, operatorId);

      expect(result).toEqual({
        id: 'station-1',
        name: dto.name,
        latitude: dto.latitude,
        longitude: dto.longitude,
        address: dto.address,
        operatingHoursStart: dto.operatingHoursStart,
        operatingHoursEnd: dto.operatingHoursEnd,
        facilities: dto.facilities,
        isActive: true,
        operatorId,
        connectorCount: 0,
        connectors: [],
        createdAt: stationData.createdAt,
        updatedAt: stationData.updatedAt,
      });
    });
  });

  describe('findAll', () => {
    const mockStations = [
      {
        id: 'st-1',
        name: 'Station 1',
        latitude: 13.75,
        longitude: 100.5,
        address: 'Addr 1',
        operatingHoursStart: '08:00',
        operatingHoursEnd: '22:00',
        facilities: [],
        isActive: true,
        operatorId: 'op-1',
        _count: { connectors: 2 },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'st-2',
        name: 'Station 2',
        latitude: 13.76,
        longitude: 100.6,
        address: 'Addr 2',
        operatingHoursStart: '06:00',
        operatingHoursEnd: '23:00',
        facilities: ['wifi'],
        isActive: false,
        operatorId: 'op-2',
        _count: { connectors: 3 },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    it('should return paginated results with default page/limit', async () => {
      mockPrismaService.station.findMany.mockResolvedValue(mockStations);
      mockPrismaService.station.count.mockResolvedValue(2);

      const result = await service.findAll({});

      expect(result.meta).toEqual({
        total: 2,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
      expect(result.items).toHaveLength(2);
      expect(mockPrismaService.station.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0, take: 20 }),
      );
    });

    it('should handle custom page and limit', async () => {
      mockPrismaService.station.findMany.mockResolvedValue([]);
      mockPrismaService.station.count.mockResolvedValue(50);

      const result = await service.findAll({ page: 3, limit: 10 });

      expect(result.meta).toEqual({
        total: 50,
        page: 3,
        limit: 10,
        totalPages: 5,
      });
      expect(mockPrismaService.station.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 20, take: 10 }),
      );
    });

    it('should cap limit at 100', async () => {
      mockPrismaService.station.findMany.mockResolvedValue([]);
      mockPrismaService.station.count.mockResolvedValue(500);

      const result = await service.findAll({ page: 1, limit: 999 });

      expect(result.meta.limit).toBe(100);
      expect(mockPrismaService.station.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 100 }),
      );
    });

    it('should filter by isActive', async () => {
      mockPrismaService.station.findMany.mockResolvedValue([mockStations[0]]);
      mockPrismaService.station.count.mockResolvedValue(1);

      await service.findAll({ isActive: true });

      expect(mockPrismaService.station.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isActive: true } }),
      );
      expect(mockPrismaService.station.count).toHaveBeenCalledWith({
        where: { isActive: true },
      });
    });

    it('should map stations to include connectorCount', async () => {
      mockPrismaService.station.findMany.mockResolvedValue([mockStations[0]]);
      mockPrismaService.station.count.mockResolvedValue(1);

      const result = await service.findAll({});

      expect(result.items[0].connectorCount).toBe(2);
      expect(result.items[0]).not.toHaveProperty('_count');
    });
  });

  describe('findOne', () => {
    it('should return station detail with connectors when found', async () => {
      const stationData = {
        id: 'station-1',
        name: 'Station X',
        latitude: 13.75,
        longitude: 100.5,
        address: 'Bangkok',
        operatingHoursStart: '08:00',
        operatingHoursEnd: '22:00',
        facilities: ['restroom'],
        isActive: true,
        operatorId: 'op-1',
        connectors: [
          { id: 'conn-1', connectorType: 'DC_CCS2', powerKw: 50 },
        ],
        _count: { connectors: 1 },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.station.findUnique.mockResolvedValue(stationData);

      const result = await service.findOne('station-1');

      expect(result.id).toBe('station-1');
      expect(result.connectors).toHaveLength(1);
      expect(result.connectorCount).toBe(1);
      expect(mockPrismaService.station.findUnique).toHaveBeenCalledWith({
        where: { id: 'station-1' },
        include: { connectors: true, _count: { select: { connectors: true } } },
      });
    });

    it('should throw NotFoundError when station does not exist', async () => {
      mockPrismaService.station.findUnique.mockResolvedValue(null);

      await expect(service.findOne('non-existent')).rejects.toThrow(
        NotFoundError,
      );
      await expect(service.findOne('non-existent')).rejects.toThrow(
        'Station not found',
      );
    });
  });

  describe('update', () => {
    const existingStation = {
      id: 'station-1',
      name: 'Old Name',
      latitude: 13.75,
      longitude: 100.5,
      address: 'Old Addr',
      operatingHoursStart: '08:00',
      operatingHoursEnd: '22:00',
      facilities: [],
      isActive: true,
      operatorId: 'op-1',
      connectors: [],
      _count: { connectors: 0 },
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('should use raw query for geo update when latitude changes', async () => {
      mockPrismaService.station.findUnique
        .mockResolvedValueOnce(existingStation)
        .mockResolvedValueOnce({ ...existingStation, latitude: 14.0 });
      mockPrismaService.$queryRaw.mockResolvedValue([]);

      await service.update('station-1', { latitude: 14.0 });

      expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('should use raw query for geo update when longitude changes', async () => {
      mockPrismaService.station.findUnique
        .mockResolvedValueOnce(existingStation)
        .mockResolvedValueOnce({ ...existingStation, longitude: 101.0 });
      mockPrismaService.$queryRaw.mockResolvedValue([]);

      await service.update('station-1', { longitude: 101.0 });

      expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('should use prisma.station.update for non-geo fields', async () => {
      mockPrismaService.station.findUnique
        .mockResolvedValueOnce(existingStation)
        .mockResolvedValueOnce({ ...existingStation, name: 'New Name' });
      mockPrismaService.station.update.mockResolvedValue({
        ...existingStation,
        name: 'New Name',
      });

      await service.update('station-1', { name: 'New Name' });

      expect(mockPrismaService.$queryRaw).not.toHaveBeenCalled();
      expect(mockPrismaService.station.update).toHaveBeenCalledWith({
        where: { id: 'station-1' },
        data: { name: 'New Name' },
      });
    });

    it('should use both raw query and prisma.update when geo + non-geo fields change', async () => {
      mockPrismaService.station.findUnique
        .mockResolvedValueOnce(existingStation)
        .mockResolvedValueOnce({
          ...existingStation,
          latitude: 14.0,
          name: 'New Name',
        });
      mockPrismaService.$queryRaw.mockResolvedValue([]);
      mockPrismaService.station.update.mockResolvedValue({});

      await service.update('station-1', { latitude: 14.0, name: 'New Name' });

      expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.station.update).toHaveBeenCalledWith({
        where: { id: 'station-1' },
        data: { name: 'New Name' },
      });
    });

    it('should throw NotFoundError when station does not exist', async () => {
      mockPrismaService.station.findUnique.mockResolvedValue(null);

      await expect(
        service.update('non-existent', { name: 'Test' }),
      ).rejects.toThrow(NotFoundError);
    });
  });
});
