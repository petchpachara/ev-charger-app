import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import request from 'supertest';
import { MonitoringController } from '../monitoring.controller';
import { MonitoringService } from '../monitoring.service';
import { AlertService } from '../alert.service';
import { PrismaService } from '../../foundation/prisma';
import { JwtAuthGuard } from '../../foundation/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../foundation/auth/guards/roles.guard';
import { AllExceptionsFilter } from '../../foundation/http/all-exceptions.filter';
import { ResponseInterceptor } from '../../foundation/http/response.interceptor';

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

let mockUser: { userId: string; roles: string[] } = {
  userId: 'operator-1',
  roles: ['STATION_OPERATOR'],
};

const MockJwtAuthGuard: CanActivate = {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    req.user = mockUser;
    return true;
  },
};

class MockRolesGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const user = req.user as { userId: string; roles: string[] };

    const handler = context.getHandler();
    const classRef = context.getClass();
    const handlerRoles: string[] | undefined =
      Reflect.getMetadata('roles', handler) ||
      Reflect.getMetadata('roles', classRef);

    if (!handlerRoles || handlerRoles.length === 0) {
      return true;
    }

    if (!user || !user.roles) {
      return false;
    }

    const hasRole = handlerRoles.some((role: string) =>
      user.roles.includes(role),
    );
    if (!hasRole) {
      throw new ForbiddenException('Insufficient role');
    }

    return true;
  }
}

describe('Monitoring Controller Integration Tests', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [MonitoringController],
      providers: [
        MonitoringService,
        AlertService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(MockJwtAuthGuard)
      .overrideGuard(RolesGuard)
      .useClass(MockRolesGuard)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { userId: 'operator-1', roles: ['STATION_OPERATOR'] };
  });

  describe('GET /monitoring/dashboard', () => {
    it('should return operator stations with connectors (200)', async () => {
      mockPrismaService.operatorStation.findMany.mockResolvedValue([
        { stationId: 'st-1' },
      ]);
      mockPrismaService.station.findMany.mockResolvedValue([
        {
          id: 'st-1',
          name: 'Station Alpha',
          connectors: [
            { id: 'conn-1', connectorType: 'DC_CCS2', powerKw: 50, status: 'AVAILABLE' },
          ],
        },
      ]);

      const res = await request(app.getHttpServer())
        .get('/monitoring/dashboard')
        .expect(200);

      expect(res.body.data.stations).toHaveLength(1);
      expect(res.body.data.stations[0].id).toBe('st-1');
      expect(res.body.data.stations[0].connectors).toHaveLength(1);
      expect(res.body.data.stations[0].connectors[0].status).toBe('AVAILABLE');
    });

    it('should return empty stations for operator with no stations', async () => {
      mockPrismaService.operatorStation.findMany.mockResolvedValue([]);

      const res = await request(app.getHttpServer())
        .get('/monitoring/dashboard')
        .expect(200);

      expect(res.body.data.stations).toEqual([]);
    });

    it('should deny EV_OWNER access (403)', async () => {
      mockUser = { userId: 'owner-1', roles: ['EV_OWNER'] };

      const res = await request(app.getHttpServer())
        .get('/monitoring/dashboard')
        .expect(403);

      expect(res.body.error).toBeDefined();
    });
  });

  describe('GET /monitoring/stats', () => {
    it('should return connector status counts (200)', async () => {
      mockPrismaService.operatorStation.findMany.mockResolvedValue([
        { stationId: 'st-1' },
      ]);
      mockPrismaService.station.findMany.mockResolvedValue([
        {
          id: 'st-1',
          connectors: [
            { id: 'c1', status: 'AVAILABLE' },
            { id: 'c2', status: 'OCCUPIED' },
            { id: 'c3', status: 'OFFLINE' },
          ],
        },
      ]);

      const res = await request(app.getHttpServer())
        .get('/monitoring/stats')
        .expect(200);

      expect(res.body.data.total).toBe(3);
      expect(res.body.data.available).toBe(1);
      expect(res.body.data.occupied).toBe(1);
      expect(res.body.data.offline).toBe(1);
      expect(res.body.data.faulted).toBe(0);
      expect(res.body.data.maintenance).toBe(0);
    });

    it('should deny EV_OWNER access (403)', async () => {
      mockUser = { userId: 'owner-1', roles: ['EV_OWNER'] };

      await request(app.getHttpServer())
        .get('/monitoring/stats')
        .expect(403);
    });
  });

  describe('GET /monitoring/alerts', () => {
    it('should return paginated alerts (200)', async () => {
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

      const res = await request(app.getHttpServer())
        .get('/monitoring/alerts?page=1&limit=20')
        .expect(200);

      expect(res.body.data.items).toHaveLength(1);
      expect(res.body.data.items[0].type).toBe('OFFLINE');
      expect(res.body.data.meta.total).toBe(1);
      expect(res.body.data.meta.page).toBe(1);
    });

    it('should use default pagination when no params', async () => {
      mockPrismaService.alert.findMany.mockResolvedValue([]);
      mockPrismaService.alert.count.mockResolvedValue(0);

      await request(app.getHttpServer())
        .get('/monitoring/alerts')
        .expect(200);

      expect(mockPrismaService.alert.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0, take: 20 }),
      );
    });
  });

  describe('POST /monitoring/alerts/:id/acknowledge', () => {
    it('should acknowledge an alert (200)', async () => {
      mockPrismaService.alert.findUnique.mockResolvedValue({
        id: 'alert-1',
        operatorId: 'operator-1',
        status: 'ACTIVE',
      });
      mockPrismaService.alert.update.mockResolvedValue({});

      const res = await request(app.getHttpServer())
        .post('/monitoring/alerts/alert-1/acknowledge')
        .expect(200);

      expect(res.body.data.acknowledged).toBe(true);
    });

    it('should return 404 when alert not found', async () => {
      mockPrismaService.alert.findUnique.mockResolvedValue(null);

      const res = await request(app.getHttpServer())
        .post('/monitoring/alerts/non-existent/acknowledge')
        .expect(404);

      expect(res.body.error.code).toBe('ALERT_NOT_FOUND');
    });

    it('should return 403 when alert belongs to another operator', async () => {
      mockPrismaService.alert.findUnique.mockResolvedValue({
        id: 'alert-1',
        operatorId: 'other-operator',
        status: 'ACTIVE',
      });

      const res = await request(app.getHttpServer())
        .post('/monitoring/alerts/alert-1/acknowledge')
        .expect(403);

      expect(res.body.error.code).toBe('ALERT_ACCESS_DENIED');
    });

    it('should deny EV_OWNER from acknowledging (403)', async () => {
      mockUser = { userId: 'owner-1', roles: ['EV_OWNER'] };

      await request(app.getHttpServer())
        .post('/monitoring/alerts/alert-1/acknowledge')
        .expect(403);
    });
  });
});
