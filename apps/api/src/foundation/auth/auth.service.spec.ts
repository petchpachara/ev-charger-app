import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

vi.mock('bcryptjs', () => ({
  hash: vi.fn(),
  compare: vi.fn(),
}));

describe('AuthService', () => {
  let authService: AuthService;
  let prismaService: any;
  let jwtService: any;
  let configService: any;

  beforeEach(() => {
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

    jwtService = {
      sign: vi.fn().mockReturnValue('mock-access-token'),
    };

    configService = {
      jwtAccessSecret: 'test-secret',
      jwtRefreshSecret: 'test-refresh-secret',
      jwtAccessTtl: 900,
    };

    // Directly instantiate AuthService with mock dependencies
    authService = new AuthService(
      prismaService as any,
      jwtService as any,
      configService as any,
    );
  });

  describe('register', () => {
    it('should hash password and create user with EV_OWNER role', async () => {
      const dto = {
        email: 'test@example.com',
        password: 'P@ssw0rd!',
        displayName: 'Test User',
      };

      prismaService.user.findUnique.mockResolvedValue(null);
      prismaService.role.findUnique.mockResolvedValue({
        id: 'role-id-1',
        name: 'EV_OWNER',
      });
      (bcrypt.hash as any).mockResolvedValue('hashed-password');
      prismaService.user.create.mockResolvedValue({ id: 'user-id-1' });

      const result = await authService.register(dto);

      expect(bcrypt.hash).toHaveBeenCalledWith('P@ssw0rd!', 10);
      expect(prismaService.user.create).toHaveBeenCalledWith({
        data: {
          email: 'test@example.com',
          phone: null,
          passwordHash: 'hashed-password',
          displayName: 'Test User',
          userRoles: {
            create: { roleId: 'role-id-1' },
          },
        },
      });
      expect(result).toEqual({ userId: 'user-id-1' });
    });

    it('should throw ConflictError if email already exists', async () => {
      const dto = {
        email: 'existing@example.com',
        password: 'P@ssw0rd!',
      };

      prismaService.user.findUnique.mockResolvedValue({ id: 'existing-user' });

      await expect(authService.register(dto)).rejects.toThrow(
        'Email already registered',
      );
    });

    it('should throw ConflictError if phone already exists', async () => {
      const dto = {
        phone: '0812345678',
        password: 'P@ssw0rd!',
      };

      // email check won't happen (no email in dto)
      // phone check returns existing user
      prismaService.user.findUnique.mockResolvedValue({ id: 'existing-user' });

      await expect(authService.register(dto)).rejects.toThrow(
        'Phone already registered',
      );
    });
  });

  describe('login', () => {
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

    it('should return tokens on successful login', async () => {
      prismaService.user.findFirst.mockResolvedValue(mockUser);
      (bcrypt.compare as any).mockResolvedValue(true);
      prismaService.refreshToken.create.mockResolvedValue({});

      const result = await authService.login('test@example.com', 'P@ssw0rd!');

      expect(result.accessToken).toBe('mock-access-token');
      expect(result.refreshToken).toBeDefined();
      expect(result.expiresIn).toBe(900);
      expect(result.roles).toEqual(['EV_OWNER']);
    });

    it('should throw UnauthorizedError for non-existent user', async () => {
      prismaService.user.findFirst.mockResolvedValue(null);

      await expect(
        authService.login('noone@example.com', 'password'),
      ).rejects.toThrow('Invalid credentials');
    });

    it('should throw UnauthorizedError for wrong password', async () => {
      prismaService.user.findFirst.mockResolvedValue(mockUser);
      (bcrypt.compare as any).mockResolvedValue(false);
      prismaService.user.update.mockResolvedValue({});

      await expect(
        authService.login('test@example.com', 'wrong-password'),
      ).rejects.toThrow('Invalid credentials');
    });

    it('should increment failedLoginCount on wrong password', async () => {
      prismaService.user.findFirst.mockResolvedValue(mockUser);
      (bcrypt.compare as any).mockResolvedValue(false);
      prismaService.user.update.mockResolvedValue({});

      await expect(
        authService.login('test@example.com', 'wrong'),
      ).rejects.toThrow();

      expect(prismaService.user.update).toHaveBeenCalledWith({
        where: { id: 'user-id-1' },
        data: { failedLoginCount: 1 },
      });
    });

    it('should lock account after 5 failed attempts', async () => {
      const userWith4Fails = { ...mockUser, failedLoginCount: 4 };
      prismaService.user.findFirst.mockResolvedValue(userWith4Fails);
      (bcrypt.compare as any).mockResolvedValue(false);
      prismaService.user.update.mockResolvedValue({});

      await expect(
        authService.login('test@example.com', 'wrong'),
      ).rejects.toThrow('Account locked');

      expect(prismaService.user.update).toHaveBeenCalledWith({
        where: { id: 'user-id-1' },
        data: {
          failedLoginCount: 5,
          status: 'LOCKED',
          lockedUntil: expect.any(Date),
        },
      });
    });

    it('should reject login for locked user within lock period', async () => {
      const lockedUser = {
        ...mockUser,
        status: 'LOCKED',
        lockedUntil: new Date(Date.now() + 10 * 60 * 1000), // 10 min from now
      };
      prismaService.user.findFirst.mockResolvedValue(lockedUser);

      await expect(
        authService.login('test@example.com', 'P@ssw0rd!'),
      ).rejects.toThrow('Account is temporarily locked');
    });

    it('should reset failedLoginCount on successful login', async () => {
      const userWithFails = { ...mockUser, failedLoginCount: 3 };
      prismaService.user.findFirst.mockResolvedValue(userWithFails);
      (bcrypt.compare as any).mockResolvedValue(true);
      prismaService.user.update.mockResolvedValue({});
      prismaService.refreshToken.create.mockResolvedValue({});

      await authService.login('test@example.com', 'P@ssw0rd!');

      expect(prismaService.user.update).toHaveBeenCalledWith({
        where: { id: 'user-id-1' },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
    });
  });

  describe('refresh', () => {
    it('should revoke old token and return new pair', async () => {
      const storedToken = {
        id: 'token-id-1',
        userId: 'user-id-1',
        tokenHash: 'some-hash',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        revokedAt: null,
        user: {
          userRoles: [{ role: { name: 'EV_OWNER' } }],
        },
      };

      prismaService.refreshToken.findFirst.mockResolvedValue(storedToken);
      prismaService.refreshToken.update.mockResolvedValue({});
      prismaService.refreshToken.create.mockResolvedValue({});

      const result = await authService.refresh('some-refresh-token');

      expect(result.accessToken).toBe('mock-access-token');
      expect(result.refreshToken).toBeDefined();
      expect(result.expiresIn).toBe(900);

      // Old token should be revoked
      expect(prismaService.refreshToken.update).toHaveBeenCalledWith({
        where: { id: 'token-id-1' },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('should throw for invalid refresh token', async () => {
      prismaService.refreshToken.findFirst.mockResolvedValue(null);

      await expect(authService.refresh('invalid-token')).rejects.toThrow(
        'Invalid refresh token',
      );
    });

    it('should throw for revoked refresh token', async () => {
      prismaService.refreshToken.findFirst.mockResolvedValue({
        id: 'token-id-1',
        revokedAt: new Date(),
        expiresAt: new Date(Date.now() + 1000000),
        user: { userRoles: [] },
      });

      await expect(authService.refresh('revoked-token')).rejects.toThrow(
        'Refresh token has been revoked',
      );
    });

    it('should throw for expired refresh token', async () => {
      prismaService.refreshToken.findFirst.mockResolvedValue({
        id: 'token-id-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() - 1000), // expired
        user: { userRoles: [] },
      });

      await expect(authService.refresh('expired-token')).rejects.toThrow(
        'Refresh token has expired',
      );
    });
  });

  describe('logout', () => {
    it('should revoke all refresh tokens for the user', async () => {
      prismaService.refreshToken.updateMany.mockResolvedValue({ count: 2 });

      await authService.logout('user-id-1');

      expect(prismaService.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-id-1', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });

  describe('getMe', () => {
    it('should return user info with roles and station scope', async () => {
      prismaService.user.findUnique.mockResolvedValue({
        id: 'user-id-1',
        email: 'test@example.com',
        phone: null,
        displayName: 'Test User',
        userRoles: [{ role: { name: 'STATION_OPERATOR' } }],
        operatorStations: [
          { stationId: 'station-1' },
          { stationId: 'station-2' },
        ],
      });

      const result = await authService.getMe('user-id-1');

      expect(result).toEqual({
        userId: 'user-id-1',
        email: 'test@example.com',
        phone: null,
        displayName: 'Test User',
        roles: ['STATION_OPERATOR'],
        stationScope: ['station-1', 'station-2'],
      });
    });

    it('should throw UnauthorizedError if user not found', async () => {
      prismaService.user.findUnique.mockResolvedValue(null);

      await expect(authService.getMe('nonexistent')).rejects.toThrow(
        'User not found',
      );
    });
  });
});
