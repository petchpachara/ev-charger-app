import { Global, Module } from '@nestjs/common';
import { LoggerModule as PinoLoggerModule } from 'nestjs-pino';

/**
 * Global logger module configured with Pino.
 * Provides structured JSON logging with correlation ID from request.
 * Log level is controlled via LOG_LEVEL environment variable.
 */
@Global()
@Module({
  imports: [
    PinoLoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL || 'info',
        transport:
          process.env.NODE_ENV === 'dev'
            ? { target: 'pino-pretty', options: { colorize: true } }
            : undefined,
        genReqId: (req) =>
          (req.headers['x-request-id'] as string) ||
          (req as any).correlationId ||
          undefined,
        customProps: (req) => ({
          correlationId:
            (req as any).correlationId ||
            (req.headers['x-request-id'] as string) ||
            undefined,
        }),
        autoLogging: true,
        serializers: {
          req: (req) => ({
            id: req.id,
            method: req.method,
            url: req.url,
          }),
          res: (res) => ({
            statusCode: res.statusCode,
          }),
        },
      },
    }),
  ],
})
export class FoundationLoggerModule {}
