import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DiscoveryService } from '../discovery.service';
import { NearbyQueryDto } from '../dto';

describe('DiscoveryService', () => {
  let service: DiscoveryService;
  let prismaService: any;
  let redisService: any;

  const mockStations = [
    {
      id: 'station-1',
      name: 'Station Alpha',
      latitude: 13.75,
      longitude: 100.5,
      address: '123 Bangkok Rd',
      operatingHoursStart: '06:00',
      operatingHoursEnd: '23:00',
      facilities: ['parking', 'wifi'],
      isActive: true,
      distanceMeters: 450,
    },
    {
      id: 'station-2',
      name: 'Station Beta',
      latitude: 13.76,
      longitude: 100.51,
      address: '456 Sukhumvit',
      operatingHoursStart: '00:00',
      operatingHoursEnd: '23:59',
      facilities: ['parking'],
      isActive: true,
      distanceMeters: 1200,
    },
  ];

  const mockConnectors = [
    {
      id: 'conn-1',
      stationId: 'station-1',
      connectorType: 'DC_CCS2',
      powerKw: 150,
      pricingTier: 'DC_ULTRA',
      status: 'AVAILABLE',
    },
    {
      id: 'conn-2',
      stationId: 'station-1',
      connectorType: 'AC_TYPE_2',
      powerKw: 22,
      pricingTier: 'AC_STANDARD',
      status: 'OCCUPIED',
    },
    {
      id: 'conn-3',
      stationId: 'station-2',
      connectorType: 'DC_CCS2',
      powerKw: 50,
      pricingTier: 'DC_FAST',
      status: 'AVAILABLE',
    },
    {
      id: 'conn-4',
      stationId: 'station-2',
      connectorType: 'DC_CCS2',
      powerKw: 50,
      pricingTier: 'DC_FAST',
      status: 'AVAILABLE',
    },
  ];

  beforeEach(() => {
    prismaService = {
      $queryRaw: vi.fn(),
      station: {
        findUnique: vi.fn(),
      },
    };

    redisService = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
      getClient: vi.fn().mockReturnValue({
        scan: vi.fn().mockResolvedValue(['0', []]),
        del: vi.fn().mockResolvedValue(0),
      }),
    };

    service = new DiscoveryService(prismaService as any, redisService as any);
  });

  describe('nearbyStations', () => {
    const baseQuery: NearbyQueryDto = {
      lat: 13.75,
      lng: 100.5,
      radius: 5000,
      availableOnly: false,
      limit: 50,
    };

    it('should return nearby stations with connector summaries', async () => {
      prismaService.$queryRaw
        .mockResolvedValueOnce(mockStations)
        .mockResolvedValueOnce(mockConnectors);

      const result = await service.nearbyStations(baseQuery);

      expect(result.stations).toHaveLength(2);
      expect(result.stations[0]).toMatchObject({
        id: 'station-1',
        name: 'Station Alpha',
        distanceMeters: 450,
        connectorSummary: {
          total: 2,
          available: 1,
          types: ['DC_CCS2', 'AC_TYPE_2'],
          maxPowerKw: 150,
          pricingTiers: ['DC_ULTRA', 'AC_STANDARD'],
        },
      });
      expect(result.stations[1]).toMatchObject({
        id: 'station-2',
        connectorSummary: {
          total: 2,
          available: 2,
          types: ['DC_CCS2'],
          maxPowerKw: 50,
          pricingTiers: ['DC_FAST'],
        },
      });
    });

    it('should return cached result when available', async () => {
      const cachedResult = { stations: [{ id: 'cached-station' }] };
      redisService.get.mockResolvedValue(JSON.stringify(cachedResult));

      const result = await service.nearbyStations(baseQuery);

      expect(result).toEqual(cachedResult);
      expect(prismaService.$queryRaw).not.toHaveBeenCalled();
    });

    it('should cache result in Redis with 30s TTL', async () => {
      prismaService.$queryRaw
        .mockResolvedValueOnce(mockStations)
        .mockResolvedValueOnce(mockConnectors);

      await service.nearbyStations(baseQuery);

      expect(redisService.set).toHaveBeenCalledWith(
        expect.stringMatching(/^discovery:nearby:/),
        expect.any(String),
        30,
      );
    });

    it('should filter by connectorType', async () => {
      prismaService.$queryRaw
        .mockResolvedValueOnce(mockStations)
        .mockResolvedValueOnce(mockConnectors);

      const result = await service.nearbyStations({
        ...baseQuery,
        connectorType: 'AC_TYPE_2',
      });

      // station-1 has AC_TYPE_2, station-2 does not
      expect(result.stations).toHaveLength(1);
      expect(result.stations[0].id).toBe('station-1');
    });

    it('should filter by minPowerKw', async () => {
      prismaService.$queryRaw
        .mockResolvedValueOnce(mockStations)
        .mockResolvedValueOnce(mockConnectors);

      const result = await service.nearbyStations({
        ...baseQuery,
        minPowerKw: 100,
      });

      // Only station-1 has connector >= 100kW
      expect(result.stations).toHaveLength(1);
      expect(result.stations[0].id).toBe('station-1');
      expect(result.stations[0].connectorSummary.maxPowerKw).toBe(150);
    });

    it('should filter by pricingTier', async () => {
      prismaService.$queryRaw
        .mockResolvedValueOnce(mockStations)
        .mockResolvedValueOnce(mockConnectors);

      const result = await service.nearbyStations({
        ...baseQuery,
        pricingTier: 'DC_FAST',
      });

      // Only station-2 has DC_FAST connectors
      expect(result.stations).toHaveLength(1);
      expect(result.stations[0].id).toBe('station-2');
    });

    it('should filter availableOnly', async () => {
      const connectorsAllOccupied = [
        { ...mockConnectors[0], status: 'OCCUPIED' },
        { ...mockConnectors[1], status: 'OCCUPIED' },
        mockConnectors[2],
        mockConnectors[3],
      ];

      prismaService.$queryRaw
        .mockResolvedValueOnce(mockStations)
        .mockResolvedValueOnce(connectorsAllOccupied);

      const result = await service.nearbyStations({
        ...baseQuery,
        availableOnly: true,
      });

      // station-1 has 0 available, station-2 has 2 available
      expect(result.stations).toHaveLength(1);
      expect(result.stations[0].id).toBe('station-2');
    });

    it('should return empty array when no stations found', async () => {
      prismaService.$queryRaw.mockResolvedValueOnce([]);

      const result = await service.nearbyStations(baseQuery);

      expect(result.stations).toHaveLength(0);
      expect(redisService.set).toHaveBeenCalled();
    });

    it('should handle stations with no connectors', async () => {
      prismaService.$queryRaw
        .mockResolvedValueOnce([mockStations[0]])
        .mockResolvedValueOnce([]);

      const result = await service.nearbyStations(baseQuery);

      expect(result.stations).toHaveLength(1);
      expect(result.stations[0].connectorSummary).toEqual({
        total: 0,
        available: 0,
        types: [],
        maxPowerKw: 0,
        pricingTiers: [],
      });
    });
  });

  describe('stationDetail', () => {
    const mockStation = {
      id: 'station-1',
      name: 'Station Alpha',
      latitude: 13.75,
      longitude: 100.5,
      address: '123 Bangkok Rd',
      operatingHoursStart: '06:00',
      operatingHoursEnd: '23:00',
      facilities: ['parking', 'wifi'],
      isActive: true,
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date('2024-01-02'),
      connectors: [
        {
          id: 'conn-1',
          stationId: 'station-1',
          connectorType: 'DC_CCS2',
          powerKw: 150,
          pricingTier: 'DC_ULTRA',
          status: 'AVAILABLE',
        },
        {
          id: 'conn-2',
          stationId: 'station-1',
          connectorType: 'AC_TYPE_2',
          powerKw: 22,
          pricingTier: 'AC_STANDARD',
          status: 'OCCUPIED',
        },
      ],
    };

    it('should return station detail with connectors and summary', async () => {
      prismaService.station.findUnique.mockResolvedValue(mockStation);

      const result = await service.stationDetail('station-1');

      expect(result.id).toBe('station-1');
      expect(result.name).toBe('Station Alpha');
      expect(result.connectors).toHaveLength(2);
      expect(result.connectors[0]).toEqual({
        id: 'conn-1',
        connectorType: 'DC_CCS2',
        powerKw: 150,
        pricingTier: 'DC_ULTRA',
        status: 'AVAILABLE',
      });
      expect(result.connectorSummary).toEqual({
        total: 2,
        available: 1,
        types: ['DC_CCS2', 'AC_TYPE_2'],
        maxPowerKw: 150,
        pricingTiers: ['DC_ULTRA', 'AC_STANDARD'],
      });
    });

    it('should throw NotFoundError for non-existent station', async () => {
      prismaService.station.findUnique.mockResolvedValue(null);

      await expect(service.stationDetail('non-existent')).rejects.toThrow(
        'Station not found',
      );
    });

    it('should not use Redis cache for detail view', async () => {
      prismaService.station.findUnique.mockResolvedValue(mockStation);

      await service.stationDetail('station-1');

      expect(redisService.get).not.toHaveBeenCalled();
    });
  });
});
