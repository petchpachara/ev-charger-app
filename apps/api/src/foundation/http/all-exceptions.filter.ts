import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AppError } from './app-error';

interface ErrorEnvelope {
  data: null;
  error: {
    code: string;
    message: string;
    details: any[];
  };
  meta: {
    requestId: string;
    timestamp: string;
  };
}

/**
 * Global exception filter that catches all exceptions and returns
 * a consistent error envelope format.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const requestId =
      (request as any).correlationId ||
      (request.headers['x-request-id'] as string) ||
      'unknown';

    const envelope = this.buildEnvelope(exception, requestId);
    const statusCode = this.getStatusCode(exception);

    this.logger.error(
      `[${requestId}] ${envelope.error.code}: ${envelope.error.message}`,
      exception instanceof Error ? exception.stack : undefined,
    );

    response.status(statusCode).json(envelope);
  }

  private buildEnvelope(exception: unknown, requestId: string): ErrorEnvelope {
    const meta = {
      requestId,
      timestamp: new Date().toISOString(),
    };

    if (exception instanceof AppError) {
      return {
        data: null,
        error: {
          code: exception.errorCode,
          message: exception.message,
          details: exception.details,
        },
        meta,
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      const message =
        typeof exceptionResponse === 'string'
          ? exceptionResponse
          : (exceptionResponse as any).message || exception.message;

      return {
        data: null,
        error: {
          code: this.httpStatusToCode(status),
          message: Array.isArray(message) ? message.join('; ') : message,
          details: Array.isArray(message) ? message : [],
        },
        meta,
      };
    }

    // Unknown error — 500
    return {
      data: null,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
        details: [],
      },
      meta,
    };
  }

  private getStatusCode(exception: unknown): number {
    if (exception instanceof AppError) {
      return exception.statusCode;
    }
    if (exception instanceof HttpException) {
      return exception.getStatus();
    }
    return 500;
  }

  private httpStatusToCode(status: number): string {
    const mapping: Record<number, string> = {
      400: 'BAD_REQUEST',
      401: 'UNAUTHORIZED',
      403: 'FORBIDDEN',
      404: 'NOT_FOUND',
      409: 'CONFLICT',
      429: 'TOO_MANY_REQUESTS',
      500: 'INTERNAL_ERROR',
    };
    return mapping[status] || `HTTP_${status}`;
  }
}
