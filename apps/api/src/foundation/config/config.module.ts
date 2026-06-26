import { Module, Global } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema } from './config.schema';
import { FoundationConfigService } from './config.service';

/**
 * Foundation ConfigModule — loads and validates environment variables
 * using Zod schema. If validation fails, the application will throw
 * an error with details and refuse to start (fail-fast behavior).
 */
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config: Record<string, unknown>) => {
        const result = envSchema.safeParse(config);

        if (!result.success) {
          const errors = result.error.errors
            .map((err) => `  - ${err.path.join('.')}: ${err.message}`)
            .join('\n');

          throw new Error(
            `\n\n❌ Environment validation failed:\n${errors}\n\n` +
              `Please check your .env file or environment variables.\n`,
          );
        }

        return result.data;
      },
    }),
  ],
  providers: [FoundationConfigService],
  exports: [FoundationConfigService],
})
export class FoundationConfigModule {}
