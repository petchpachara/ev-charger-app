import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from './config.schema';

/**
 * Typed wrapper around NestJS ConfigService.
 * Provides type-safe access to validated environment variables.
 */
@Injectable()
export class FoundationConfigService {
  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  get<K extends keyof EnvConfig>(key: K): EnvConfig[K] {
    return this.configService.get(key, { infer: true });
  }

  get databaseUrl(): string {
    return this.get('DATABASE_URL');
  }

  get redisUrl(): string {
    return this.get('REDIS_URL');
  }

  get jwtAccessSecret(): string {
    return this.get('JWT_ACCESS_SECRET');
  }

  get jwtRefreshSecret(): string {
    return this.get('JWT_REFRESH_SECRET');
  }

  get jwtAccessTtl(): number {
    return this.get('JWT_ACCESS_TTL');
  }

  get sentryDsn(): string | undefined {
    return this.get('SENTRY_DSN');
  }

  get paymentProviderKey(): string | undefined {
    return this.get('PAYMENT_PROVIDER_KEY');
  }

  get ocppSimulatorEnabled(): boolean {
    return this.get('OCPP_SIMULATOR_ENABLED');
  }

  get port(): number {
    return this.get('PORT');
  }

  get nodeEnv(): 'dev' | 'staging' | 'production' {
    return this.get('NODE_ENV');
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }

  get isDev(): boolean {
    return this.nodeEnv === 'dev';
  }
}
