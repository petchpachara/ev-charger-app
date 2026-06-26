import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { v4 as uuidv4 } from 'uuid';
import { Request } from 'express';

export interface ResponseEnvelope<T = any> {
  data: T;
  error: null;
  meta: {
    requestId: string;
    timestamp: string;
  };
}

/**
 * Wraps all successful responses in the standard envelope format.
 * Injects a correlationId (uuid v4) per request; uses X-Request-Id header if present.
 */
@Injectable()
export class ResponseInterceptor<T>
  implements NestInterceptor<T, ResponseEnvelope<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ResponseEnvelope<T>> {
    const request = context.switchToHttp().getRequest<Request>();

    const requestId =
      (request.headers['x-request-id'] as string) || uuidv4();

    // Attach correlationId to request for downstream consumers (logger, filter)
    (request as any).correlationId = requestId;

    return next.handle().pipe(
      map((data) => ({
        data,
        error: null,
        meta: {
          requestId,
          timestamp: new Date().toISOString(),
        },
      })),
    );
  }
}
