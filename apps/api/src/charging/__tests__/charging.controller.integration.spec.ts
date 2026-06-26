import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, HttpStatus, ExecutionContext, CanActivate } from '@nestjs/common';
import request from 'supertest';
import { ChargingController } from '../charging.controller';
import { ChargingSessionService } from '../charging.service';
import { JwtAuthGuard } from '../../foundation/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../foundation/auth/guards/roles.guard';

// Mock guards for integration tests — skip real JWT/RBAC
const mockUser = { userId: 'test-user-1', roles: ['EV_OWNER'] };

const MockJwtAuthGuard: CanActivate = {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    req.user = mockUser;
    return true;
  },
};

// Mock service
const mockService = {
  startSession: vi.fn(),
  stopSession: vi.fn(),
  getActiveSessions: vi.fn(),
  getSessionHistory: vi.fn(),
};

describe('ChargingController (Integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [ChargingController],
      providers: [
        { provide: ChargingSessionService, useValue: mockService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(MockJwtAuthGuard)
      .overrideGuard(RolesGuard)
      .useValue(MockJwtAuthGuard)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('POST /sessions/start', () => {
    it('should start a session with valid body', async () => {
      const sessionResult = {
        id: 'session-1',
        status: 'CHARGING',
        startTime: new Date().toISOString(),
      };
      mockService.startSession.mockResolvedValue(sessionResult);

      const res = await request(app.getHttpServer())
        .post('/sessions/start')
        .send({ connectorId: '550e8400-e29b-41d4-a716-446655440000' })
        .expect(HttpStatus.CREATED);

      expect(res.body).toEqual(sessionResult);
      expect(mockService.startSession).toHaveBeenCalledWith(
        { connectorId: '550e8400-e29b-41d4-a716-446655440000' },
        'test-user-1',
      );
    });

    it('should start a session with target mode', async () => {
      mockService.startSession.mockResolvedValue({ id: 's2', status: 'CHARGING' });

      await request(app.getHttpServer())
        .post('/sessions/start')
        .send({
          connectorId: '550e8400-e29b-41d4-a716-446655440000',
          targetMode: 'TARGET_KWH',
          targetValue: 30,
        })
        .expect(HttpStatus.CREATED);

      expect(mockService.startSession).toHaveBeenCalledWith(
        {
          connectorId: '550e8400-e29b-41d4-a716-446655440000',
          targetMode: 'TARGET_KWH',
          targetValue: 30,
        },
        'test-user-1',
      );
    });

    it('should reject invalid connectorId', async () => {
      const res = await request(app.getHttpServer())
        .post('/sessions/start')
        .send({ connectorId: 'not-a-uuid' });

      expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    });
  });

  describe('POST /sessions/:id/stop', () => {
    it('should stop a session', async () => {
      mockService.stopSession.mockResolvedValue({
        id: 'session-1',
        status: 'COMPLETED',
      });

      const res = await request(app.getHttpServer())
        .post('/sessions/session-1/stop')
        .expect(HttpStatus.OK);

      expect(res.body.status).toBe('COMPLETED');
      expect(mockService.stopSession).toHaveBeenCalledWith(
        'session-1',
        'test-user-1',
      );
    });
  });

  describe('GET /sessions/active', () => {
    it('should return active sessions', async () => {
      const sessions = [{ id: 's1', status: 'CHARGING' }];
      mockService.getActiveSessions.mockResolvedValue(sessions);

      const res = await request(app.getHttpServer())
        .get('/sessions/active')
        .expect(HttpStatus.OK);

      expect(res.body).toEqual(sessions);
      expect(mockService.getActiveSessions).toHaveBeenCalledWith('test-user-1');
    });
  });

  describe('GET /sessions/history', () => {
    it('should return paginated history', async () => {
      const result = {
        items: [{ id: 's1' }],
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      };
      mockService.getSessionHistory.mockResolvedValue(result);

      const res = await request(app.getHttpServer())
        .get('/sessions/history?page=1&limit=20')
        .expect(HttpStatus.OK);

      expect(res.body).toEqual(result);
      expect(mockService.getSessionHistory).toHaveBeenCalledWith(
        'test-user-1',
        1,
        20,
      );
    });

    it('should use default pagination', async () => {
      mockService.getSessionHistory.mockResolvedValue({ items: [], meta: {} });

      await request(app.getHttpServer())
        .get('/sessions/history')
        .expect(HttpStatus.OK);

      expect(mockService.getSessionHistory).toHaveBeenCalledWith(
        'test-user-1',
        1,
        20,
      );
    });
  });
});
