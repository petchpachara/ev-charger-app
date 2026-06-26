import { PipeTransform, Injectable } from '@nestjs/common';
import { ZodSchema, ZodError } from 'zod';
import { ValidationError } from './app-error';

/**
 * NestJS pipe that validates input against a Zod schema.
 * On failure, throws a ValidationError with field-level details.
 *
 * Usage:
 *   @UsePipes(new ZodValidationPipe(mySchema))
 *   // or
 *   @Body(new ZodValidationPipe(mySchema))
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodSchema) {}

  transform(value: unknown): unknown {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      const details = this.formatErrors(result.error);
      throw new ValidationError('Validation failed', details);
    }

    return result.data;
  }

  private formatErrors(error: ZodError): any[] {
    return error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
      code: issue.code,
    }));
  }
}
