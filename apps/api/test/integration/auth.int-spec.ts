import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { createHash } from 'crypto';

import { AuthController } from '../../src/foundation/auth/auth.controller';
import { AuthService } from '../../src/foundation/auth/auth.service';
import { JwtStrategy } from '../../src/foundation/auth/strategies/jwt.strategy';
import { JwtAuthGuard } from '../../src/foundation/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../src/foundation/auth/guards/roles.guard';
import { PrismaService } from '../../src/foundation/prisma/prisma.service';
import { FoundationConfigService } from '../../src/foundation/config/config.service';
import { ResponseInterceptor } from '../../src/foundation/http/response.interceptor';
import { AllExceptionsFilter } from '../../src/foundation/http/all-exceptions.filter';

// Mock bcryptjs at module level — vi.mocked() to control per test
const mockHash = vi.fn().mockResolvedValue('hashed-password');
const mockCompare = vi.fn().mockResolvedValue(true);

vi.mock('bcryptjs', () => ({
  hash: (...args: any[]) => mockHash(...args),
  compare: (...args: any[]) => mockCompare(...args),
  default: {
    hash: (...args: any[]) => mockHash(...args),
    compare: (...args: any[]) => mockCompare(...args),
  },
}));

/**
 * Integration tests for Auth endpoints.
 * Uses NestJS testing module with mocked PrismaService.
 */
describe('Auth Integration', () => {
  let app: INestApplication;
  let prismaService: any;
  let jwtService: JwtService;

  const JWT_SECRET = 'test-jwt-access-secret-key';
  const JWT_TTL = 900;

  const mockConfigService = {
    jwtAccessSecret: JWT_SECRET,
    jwtRefreshSecret: 'test-jwt-refresh-secret-key',
    jwtAccessTtl: JWT_TTL,
  };

  function generateAccessToken(
    userId: string,
    roles: string[] = ['EV_OWNER'],
  ): string {
    return jwtService.sign({ sub: userId, roles });
  }

  function hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  beforeAll(async () => {
    prismaService = {
      user: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      role: {
        findUnique: vi.fn(),
      },
      refreshToken: {
        create: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      operatorStation: {
        findFirst: vi.fn(),
      },
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: JWT_SECRET,
          signOptions: { expiresIn: JWT_TTL },
        }),
      ],
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useFactory: (jwtSvc: JwtService) =>
            new AuthService(prismaService as any, jwtSvc, mockConfigService as any),
          inject: [JwtService],
        },
        {
          provide: JwtStrategy,
          useFactory: () => new JwtStrategy(mockConfigService as any),
        },
        JwtAuthGuard,
        RolesGuard,
        { provide: PrismaService, useValue: prismaService },
        { provide: FoundationConfigService, useValue: mockConfigService },
      ],
    })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    jwtService = moduleFixture.get<JwtService>(JwtService);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    // Reset all prisma mocks but keep bcrypt defaults
    vi.clearAllMocks();
    mockHash.mockResolvedValue('hashed-password');
    mockCompare.mockResolvedValue(true);
  });

  describe('POST /api/v1/auth/register', () => {
    it('should register a new user successfully (201)', async () => {
      prismaService.user.findUnique.mockResolvedValue(null);
      prismaService.role.findUnique.mockResolvedValue({
        id: 'role-ev-owner',
        name: 'EV_OWNER',
      });
      prismaService.user.create.mockResolvedValue({ id: 'new-user-id' });

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: 'new@example.com',
          password: 'P@ssw0rd!',
          displayName: 'New User',
        })
        .expect(201);

      expect(res.body.data.userId).toBe('new-user-id');
      expect(res.body.data.verificationSent).toBe(true);
      expect(res.body.error).toBeNull();
    });

    it('should return 409 for duplicate email', async () => {
      prismaService.user.findUnique.mockResolvedValue({ id: 'existing-user' });

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: 'existing@example.com',
          password: 'P@ssw0rd!',
        })
        .expect(409);

      expect(res.body.error.code).toBe('USER_ALREADY_EXISTS');
    });

    it('should return 400 for validation failure (no email or phone)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          password: 'P@ssw0rd!',
        })
        .expect(400);

      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should return 400 for weak password', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: 'test@example.com',
          password: '123',
        })
        .expect(400);

      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/v1/auth/login', () => {
    const mockUser = {
      id: 'user-id-1',
      email: 'test@example.com',
      phone: null,
      passwordHash: 'hashed-password',
      status: 'ACTIVE',
      failedLoginCount: 0,
      lockedUntil: null,
      userRoles: [{ role: { name: 'EV_OWNER' } }],
    };

    it('should login successfully and return tokens (200)', async () => {
      prismaService.user.findFirst.mockResolvedValue(mockUser);
      mockCompare.mockResolvedValue(true);
      prismaService.refreshToken.create.mockResolvedValue({});

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          identifier: 'test@example.com',
          password: 'P@ssw0rd!',
        })
        .expect(200);

      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      expect(res.body.data.expiresIn).toBe(900);
      expect(res.body.data.roles).toEqual(['EV_OWNER']);
    });

    it('should return 401 for wrong password', async () => {
      prismaService.user.findFirst.mockResolvedValue(mockUser);
      mockCompare.mockResolvedValue(false);
      prismaService.user.update.mockResolvedValue({});

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          identifier: 'test@example.com',
          password: 'wrong-password',
        })
        .expect(401);

      expect(res.body.error.code).toBe('AUTH_INVALID_CREDENTIALS');
    });

    it('should lock account after 5 failed attempts', async () => {
      const userWith4Fails = { ...mockUser, failedLoginCount: 4 };
      prismaService.user.findFirst.mockResolvedValue(userWith4Fails);
      mockCompare.mockResolvedValue(false);
      prismaService.user.update.mockResolvedValue({});

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          identifier: 'test@example.com',
          password: 'wrong',
        })
        .expect(429);

      expect(res.body.error.code).toBe('AUTH_TOO_MANY_ATTEMPTS');
    });

    it('should reject locked user within lock period', async () => {
      const lockedUser = {
        ...mockUser,
        status: 'LOCKED',
        lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
      };
      prismaService.user.findFirst.mockResolvedValue(lockedUser);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          identifier: 'test@example.com',
          password: 'P@ssw0rd!',
        })
        .expect(429);

      expect(res.body.error.code).toBe('AUTH_TOO_MANY_ATTEMPTS');
    });
  });

  describe('POST /api/v1/auth/refresh', () => {
    it('should refresh tokens successfully (200)', async () => {
      const storedToken = {
        id: 'token-id-1',
        userId: 'user-id-1',
        tokenHash: hashToken('valid-refresh-token'),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        revokedAt: null,
        user: {
          userRoles: [{ role: { name: 'EV_OWNER' } }],
        },
      };

      prismaService.refreshToken.findFirst.mockResolvedValue(storedToken);
      prismaService.refreshToken.update.mockResolvedValue({});
      prismaService.refreshToken.create.mockResolvedValue({});

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: 'valid-refresh-token' })
        .expect(200);

      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      expect(res.body.data.expiresIn).toBe(900);
    });

    it('should return 401 for invalid (non-existent) refresh token', async () => {
      prismaService.refreshToken.findFirst.mockResolvedValue(null);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: 'invalid-token' })
        .expect(401);

      expect(res.body.error.code).toBe('AUTH_REFRESH_INVALID');
    });

    it('should return 401 for revoked refresh token', async () => {
      prismaService.refreshToken.findFirst.mockResolvedValue({
        id: 'token-id-1',
        revokedAt: new Date(),
        expiresAt: new Date(Date.now() + 1000000),
        user: { userRoles: [] },
      });

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: 'revoked-token' })
        .expect(401);

      expect(res.body.error.code).toBe('AUTH_REFRESH_INVALID');
    });

    it('should return 401 for expired refresh token', async () => {
      prismaService.refreshToken.findFirst.mockResolvedValue({
        id: 'token-id-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() - 1000),
        user: { userRoles: [] },
      });

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: 'expired-token' })
        .expect(401);

      expect(res.body.error.code).toBe('AUTH_REFRESH_INVALID');
    });
  });

  describe('POST /api/v1/auth/logout', () => {
    it('should logout successfully (200)', async () => {
      prismaService.refreshToken.updateMany.mockResolvedValue({ count: 1 });

      const token = generateAccessToken('user-id-1');

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.data.loggedOut).toBe(true);
    });

    it('should return 401 without Bearer token', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .expect(401);
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('should return current user info with roles', async () => {
      prismaService.user.findUnique.mockResolvedValue({
        id: 'user-id-1',
        email: 'test@example.com',
        phone: null,
        displayName: 'Test User',
        userRoles: [{ role: { name: 'EV_OWNER' } }],
        operatorStations: [],
      });

      const token = generateAccessToken('user-id-1');

      const res = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.data.userId).toBe('user-id-1');
      expect(res.body.data.roles).toEqual(['EV_OWNER']);
      expect(res.body.data.stationScope).toEqual([]);
    });

    it('should return station scope for operator', async () => {
      prismaService.user.findUnique.mockResolvedValue({
        id: 'operator-id-1',
        email: 'operator@example.com',
        phone: null,
        displayName: 'Operator',
        userRoles: [{ role: { name: 'STATION_OPERATOR' } }],
        operatorStations: [
          { stationId: 'station-1' },
          { stationId: 'station-2' },
        ],
      });

      const token = generateAccessToken('operator-id-1', ['STATION_OPERATOR']);

      const res = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.data.roles).toEqual(['STATION_OPERATOR']);
      expect(res.body.data.stationScope).toEqual(['station-1', 'station-2']);
    });

    it('should return 401 without Bearer token', async () => {
      await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    });
  });

  describe('RBAC - Role-based access control', () => {
    it('should deny access when user provides invalid/expired token', async () => {
      const expiredToken =
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMiLCJyb2xlcyI6W10sImlhdCI6MTAwMDAwMDAwMCwiZXhwIjoxMDAwMDAwMDAxfQ.invalid';

      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`)
        .expect(401);
    });
  });
});
