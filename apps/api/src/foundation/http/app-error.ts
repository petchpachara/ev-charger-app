/**
 * Base application error class.
 * All domain/application errors should extend this class.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;
  public readonly details: any[];

  constructor(
    message: string,
    statusCode: number,
    errorCode: string,
    details: any[] = [],
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details: any[] = []) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(
    message = 'Unauthorized',
    errorCode = 'AUTH_UNAUTHORIZED',
    details: any[] = [],
  ) {
    super(message, 401, errorCode, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = 'Forbidden',
    errorCode = 'FORBIDDEN',
    details: any[] = [],
  ) {
    super(message, 403, errorCode, details);
  }
}

export class NotFoundError extends AppError {
  constructor(
    message = 'Resource not found',
    errorCode = 'NOT_FOUND',
    details: any[] = [],
  ) {
    super(message, 404, errorCode, details);
  }
}

export class ConflictError extends AppError {
  constructor(
    message = 'Conflict',
    errorCode = 'CONFLICT',
    details: any[] = [],
  ) {
    super(message, 409, errorCode, details);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(
    message = 'Too many requests',
    errorCode = 'TOO_MANY_REQUESTS',
    details: any[] = [],
  ) {
    super(message, 429, errorCode, details);
  }
}
