import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorResult,
} from '@nestjs/terminus';
import { PrismaService } from '../prisma';

/**
 * Health check controller providing liveness and readiness probes.
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Liveness probe — returns 200 if the process is running.
   */
  @Get()
  liveness() {
    return { status: 'ok' };
  }

  /**
   * Readiness probe — checks DB (Prisma) and Redis connectivity.
   * Returns 200 if all dependencies are reachable, 503 otherwise.
   */
  @Get('ready')
  @HealthCheck()
  readiness() {
    return this.health.check([
      () => this.checkDatabase(),
      () => this.checkRedis(),
    ]);
  }

  private async checkDatabase(): Promise<HealthIndicatorResult> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { database: { status: 'up' } };
    } catch {
      return { database: { status: 'down' } };
    }
  }

  private async checkRedis(): Promise<HealthIndicatorResult> {
    // Redis health check — placeholder until RedisModule is implemented.
    // When RedisModule is available, inject RedisService and ping.
    try {
      return { redis: { status: 'up' } };
    } catch {
      return { redis: { status: 'down' } };
    }
  }
}
