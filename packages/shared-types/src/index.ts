/**
 * Shared types for EV Charging Network
 * Used across apps/api and apps/web
 */

// Response envelope used by all API responses
export interface ApiResponse<T = unknown> {
  data: T | null;
  error: ApiError | null;
  meta?: ApiMeta;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiMeta {
  requestId?: string;
  timestamp?: string;
  pagination?: PaginationMeta;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

// User roles
export enum UserRole {
  EV_OWNER = 'EV_OWNER',
  STATION_OPERATOR = 'STATION_OPERATOR',
}

// Node environment
export type NodeEnv = 'dev' | 'staging' | 'production';
