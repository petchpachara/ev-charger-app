import { z } from 'zod';

/**
 * Zod schema for environment variable validation.
 * All environment variables are validated at application bootstrap.
 * If validation fails, the application will not start (fail-fast).
 */
export const envSchema = z.object({
  // Database
  DATABASE_URL: z.string().url({ message: 'DATABASE_URL must be a valid URL' }),

  // Redis
  REDIS_URL: z.string().url({ message: 'REDIS_URL must be a valid URL' }),

  // JWT
  JWT_ACCESS_SECRET: z
    .string()
    .min(8, { message: 'JWT_ACCESS_SECRET must be at least 8 characters' }),
  JWT_REFRESH_SECRET: z
    .string()
    .min(8, { message: 'JWT_REFRESH_SECRET must be at least 8 characters' }),
  JWT_ACCESS_TTL: z.coerce.number().default(900),

  // Observability
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace'])
    .default('info'),
  SENTRY_DSN: z.string().optional(),

  // Payment
  PAYMENT_PROVIDER_KEY: z.string().optional(),

  // OCPP
  OCPP_SIMULATOR_ENABLED: z.coerce.boolean().default(false),

  // Server
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['dev', 'staging', 'production']).default('dev'),
});

export type EnvConfig = z.infer<typeof envSchema>;
