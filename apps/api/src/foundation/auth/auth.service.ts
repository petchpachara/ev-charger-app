import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { FoundationConfigService } from '../config/config.service';
import {
  ConflictError,
  UnauthorizedError,
  TooManyRequestsError,
} from '../http/app-error';
import { RegisterDtoType } from './dto';

const SALT_ROUNDS = 10;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const REFRESH_TOKEN_TTL_DAYS = 7;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: FoundationConfigService,
  ) {}

  /**
   * Register a new user with EV_OWNER role.
   */
  async register(dto: RegisterDtoType): Promise<{ userId: string }> {
    // Check uniqueness
    if (dto.email) {
      const existingEmail = await this.prisma.user.findUnique({
        where: { email: dto.email },
      });
      if (existingEmail) {
        throw new ConflictError(
          'Email already registered',
          'USER_ALREADY_EXISTS',
        );
      }
    }

    if (dto.phone) {
      const existingPhone = await this.prisma.user.findUnique({
        where: { phone: dto.phone },
      });
      if (existingPhone) {
        throw new ConflictError(
          'Phone already registered',
          'USER_ALREADY_EXISTS',
        );
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

    // Get EV_OWNER role
    const evOwnerRole = await this.prisma.role.findUnique({
      where: { name: 'EV_OWNER' },
    });

    if (!evOwnerRole) {
      throw new Error('EV_OWNER role not found. Please seed the database.');
    }

    const user = await this.prisma.user.create({
      data: {
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        passwordHash,
        displayName: dto.displayName ?? null,
        userRoles: {
          create: { roleId: evOwnerRole.id },
        },
      },
    });

    return { userId: user.id };
  }

  /**
   * Authenticate user by email or phone + password.
   * Implements account locking after 5 failed attempts in 15 minutes.
   */
  async login(
    identifier: string,
    password: string,
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    roles: string[];
  }> {
    // Find user by email OR phone
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { phone: identifier }],
      },
      include: {
        userRoles: { include: { role: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedError(
        'Invalid credentials',
        'AUTH_INVALID_CREDENTIALS',
      );
    }

    // Check if account is locked
    if (user.status === 'LOCKED' && user.lockedUntil) {
      if (new Date() < user.lockedUntil) {
        throw new TooManyRequestsError(
          'Account is temporarily locked due to too many failed login attempts',
          'AUTH_TOO_MANY_ATTEMPTS',
        );
      }
      // Lock period has expired, unlock the account
      await this.prisma.user.update({
        where: { id: user.id },
        data: { status: 'ACTIVE', failedLoginCount: 0, lockedUntil: null },
      });
    }

    // Verify password
    const passwordValid = await bcrypt.compare(password, user.passwordHash);

    if (!passwordValid) {
      const newFailedCount = user.failedLoginCount + 1;

      if (newFailedCount >= MAX_FAILED_ATTEMPTS) {
        // Lock the account
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginCount: newFailedCount,
            status: 'LOCKED',
            lockedUntil: new Date(Date.now() + LOCK_DURATION_MS),
          },
        });
        throw new TooManyRequestsError(
          'Account locked due to too many failed login attempts',
          'AUTH_TOO_MANY_ATTEMPTS',
        );
      }

      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: newFailedCount },
      });

      throw new UnauthorizedError(
        'Invalid credentials',
        'AUTH_INVALID_CREDENTIALS',
      );
    }

    // Reset failed login count on success
    if (user.failedLoginCount > 0) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
    }

    const roles = user.userRoles.map((ur: { role: { name: string } }) => ur.role.name);
    const tokens = await this.generateTokens(user.id, roles);

    return {
      ...tokens,
      roles,
    };
  }

  /**
   * Refresh token rotation: verify old token, revoke it, issue new pair.
   */
  async refresh(
    refreshToken: string,
  ): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
    const tokenHash = this.hashToken(refreshToken);

    const storedToken = await this.prisma.refreshToken.findFirst({
      where: { tokenHash },
      include: {
        user: {
          include: { userRoles: { include: { role: true } } },
        },
      },
    });

    if (!storedToken) {
      throw new UnauthorizedError(
        'Invalid refresh token',
        'AUTH_REFRESH_INVALID',
      );
    }

    if (storedToken.revokedAt) {
      throw new UnauthorizedError(
        'Refresh token has been revoked',
        'AUTH_REFRESH_INVALID',
      );
    }

    if (new Date() > storedToken.expiresAt) {
      throw new UnauthorizedError(
        'Refresh token has expired',
        'AUTH_REFRESH_INVALID',
      );
    }

    // Revoke old token
    await this.prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { revokedAt: new Date() },
    });

    // Issue new pair
    const roles = storedToken.user.userRoles.map((ur: { role: { name: string } }) => ur.role.name);
    return this.generateTokens(storedToken.userId, roles);
  }

  /**
   * Revoke a specific refresh token (logout).
   */
  async logout(userId: string): Promise<void> {
    // Revoke all active refresh tokens for the user
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Get current user info with roles and station scope.
   */
  async getMe(userId: string): Promise<{
    userId: string;
    email: string | null;
    phone: string | null;
    displayName: string | null;
    roles: string[];
    stationScope: string[];
  }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        userRoles: { include: { role: true } },
        operatorStations: true,
      },
    });

    if (!user) {
      throw new UnauthorizedError('User not found', 'AUTH_UNAUTHORIZED');
    }

    const roles = user.userRoles.map((ur: { role: { name: string } }) => ur.role.name);
    const stationScope = user.operatorStations.map((os: { stationId: string }) => os.stationId);

    return {
      userId: user.id,
      email: user.email,
      phone: user.phone,
      displayName: user.displayName,
      roles,
      stationScope,
    };
  }

  /**
   * Generate access + refresh token pair.
   */
  private async generateTokens(
    userId: string,
    roles: string[],
  ): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
    const expiresIn = this.configService.jwtAccessTtl;

    const accessToken = this.jwtService.sign(
      { sub: userId, roles },
      { expiresIn },
    );

    // Generate random refresh token and store hash in DB
    const rawRefreshToken = uuidv4();
    const tokenHash = this.hashToken(rawRefreshToken);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(
          Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
        ),
      },
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn,
    };
  }

  /**
   * Hash a token using SHA-256 for storage.
   */
  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
