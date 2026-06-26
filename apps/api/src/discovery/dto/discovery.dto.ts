import { z } from 'zod';

/**
 * Zod schema for GET /discovery/nearby query parameters.
 * Validates and coerces query string values to proper types.
 */
export const NearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().int().min(100).max(1000000).default(50000),
  connectorType: z
    .enum(['AC_TYPE_2', 'DC_CCS2', 'DC_CHADEMO'])
    .optional(),
  minPowerKw: z.coerce.number().min(0).optional(),
  pricingTier: z
    .enum(['AC_STANDARD', 'DC_FAST', 'DC_ULTRA'])
    .optional(),
  availableOnly: z
    .union([z.literal('true'), z.literal('false'), z.boolean()])
    .transform((val) => val === true || val === 'true')
    .default(false),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type NearbyQueryDto = z.infer<typeof NearbyQuerySchema>;

/**
 * Result type for nearby PostGIS query
 */
export interface StationNearbyResult {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address: string | null;
  operatingHoursStart: string | null;
  operatingHoursEnd: string | null;
  facilities: string[];
  isActive: boolean;
  distanceMeters: number;
}

/**
 * Connector row from aggregation query
 */
export interface ConnectorRow {
  id: string;
  stationId: string;
  connectorType: string;
  powerKw: number;
  pricingTier: string;
  status: string;
}

/**
 * Connector summary per station
 */
export interface ConnectorSummary {
  total: number;
  available: number;
  types: string[];
  maxPowerKw: number;
  pricingTiers: string[];
}

/**
 * Final nearby station response item
 */
export interface NearbyStationItem {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address: string | null;
  distanceMeters: number;
  isActive: boolean;
  operatingHoursStart: string | null;
  operatingHoursEnd: string | null;
  facilities: string[];
  connectorSummary: ConnectorSummary;
}
