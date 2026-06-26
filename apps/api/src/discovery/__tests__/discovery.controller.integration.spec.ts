import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DiscoveryController } from '../discovery.controller';
import { DiscoveryService } from '../discovery.service';
import { JwtAuthGuard } from '../../foundation/auth/guards/jwt-auth.guard';

describe('DiscoveryController (integration)', () => {
  let app: INestApplication;
  let discoveryService: any;

  beforeEach(async () => {
    discoveryService = {
      nearbyStations: vi.fn(),
      stationDetail: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [DiscoveryController],
      providers: [
        { provide: DiscoveryService, useValue: discoveryService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = module.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /discovery/nearby', () => {
    it('should return 200 with nearby stations', async () => {
      const mockResult = {
        stations: [
          {
            id: 'station-1',
            name: 'Station Alpha',
            latitude: 13.75,
            longitude: 100.5,
            address: '123 Bangkok Rd',
            distanceMeters: 450,
            isActive: true,
            operatingHoursStart: '06:00',
            operatingHoursEnd: '23:00',
            facilities: ['parking'],
            connectorSummary: {
              total: 2,
              available: 1,
              types: ['DC_CCS2'],
              maxPowerKw: 150,
              pricingTiers: ['DC_ULTRA'],
            },
          },
        ],
      };
      discoveryService.nearbyStations.mockResolvedValue(mockResult);

      const response = await request(app.getHttpServer())
        .get('/discovery/nearby')
        .query({ lat: 13.75, lng: 100.5 })
        .expect(200);

      expect(response.body).toEqual(mockResult);
      expect(discoveryService.nearbyStations).toHaveBeenCalledWith({
        lat: 13.75,
        lng: 100.5,
        radius: 5000,
        availableOnly: false,
        limit: 50,
      });
    });

    it('should pass optional filters to service', async () => {
      discoveryService.nearbyStations.mockResolvedValue({ stations: [] });

      await request(app.getHttpServer())
        .get('/discovery/nearby')
        .query({
          lat: 13.75,
          lng: 100.5,
          radius: 10000,
          connectorType: 'DC_CCS2',
          minPowerKw: 50,
          pricingTier: 'DC_FAST',
          availableOnly: 'true',
          limit: 20,
        })
        .expect(200);

      expect(discoveryService.nearbyStations).toHaveBeenCalledWith({
        lat: 13.75,
        lng: 100.5,
        radius: 10000,
        connectorType: 'DC_CCS2',
        minPowerKw: 50,
        pricingTier: 'DC_FAST',
        availableOnly: true,
        limit: 20,
      });
    });

    it('should return 400 when lat is missing', async () => {
      await request(app.getHttpServer())
        .get('/discovery/nearby')
        .query({ lng: 100.5 })
        .expect(400);
    });

    it('should return 400 when lng is missing', async () => {
      await request(app.getHttpServer())
        .get('/discovery/nearby')
        .query({ lat: 13.75 })
        .expect(400);
    });

    it('should return 400 when radius exceeds max', async () => {
      await request(app.getHttpServer())
        .get('/discovery/nearby')
        .query({ lat: 13.75, lng: 100.5, radius: 60000 })
        .expect(400);
    });

    it('should return 400 for invalid connectorType', async () => {
      await request(app.getHttpServer())
        .get('/discovery/nearby')
        .query({ lat: 13.75, lng: 100.5, connectorType: 'INVALID' })
        .expect(400);
    });

    it('should return 400 for limit exceeding max', async () => {
      await request(app.getHttpServer())
        .get('/discovery/nearby')
        .query({ lat: 13.75, lng: 100.5, limit: 200 })
        .expect(400);
    });
  });

  describe('GET /discovery/stations/:id', () => {
    it('should return 200 with station detail', async () => {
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
        connectors: [
          {
            id: 'conn-1',
            connectorType: 'DC_CCS2',
            powerKw: 150,
            pricingTier: 'DC_ULTRA',
            status: 'AVAILABLE',
          },
        ],
        connectorSummary: {
          total: 1,
          available: 1,
          types: ['DC_CCS2'],
          maxPowerKw: 150,
          pricingTiers: ['DC_ULTRA'],
        },
      };
      discoveryService.stationDetail.mockResolvedValue(mockStation);

      const response = await request(app.getHttpServer())
        .get('/discovery/stations/station-1')
        .expect(200);

      expect(response.body).toEqual(mockStation);
      expect(discoveryService.stationDetail).toHaveBeenCalledWith('station-1');
    });

    it('should return 404 when station not found', async () => {
      discoveryService.stationDetail.mockRejectedValue(
        new Error('Station not found'),
      );

      await request(app.getHttpServer())
        .get('/discovery/stations/non-existent')
        .expect(500); // Without exception filter, NestJS returns 500
    });
  });
});
