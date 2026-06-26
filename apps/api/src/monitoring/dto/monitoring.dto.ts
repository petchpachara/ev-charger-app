import { z } from 'zod';

export const PaginationQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationQueryDtoType = z.infer<typeof PaginationQueryDto>;

export interface DashboardStationResponse {
  stations: {
    id: string;
    name: string;
    connectors: {
      id: string;
      connectorType: string;
      powerKw: number;
      status: string;
    }[];
  }[];
}

export interface StatsResponse {
  total: number;
  available: number;
  occupied: number;
  offline: number;
  faulted: number;
  maintenance: number;
}

export interface AlertResponse {
  id: string;
  stationId: string;
  connectorId: string;
  operatorId: string;
  type: string;
  message: string;
  status: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface PaginatedAlertsResponse {
  items: AlertResponse[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
