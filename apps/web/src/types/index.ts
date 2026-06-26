export interface ApiResponse<T> {
  data: T;
  error: { code: string; message: string } | null;
  meta: { requestId: string; timestamp: string };
}

export interface PaginatedResponse<T> {
  data: T[];
  error: { code: string; message: string } | null;
  meta: {
    requestId: string;
    timestamp: string;
    pagination?: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
}

export interface Station {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address: string;
  operatingHours: string | null;
  facilities: string[];
  isActive: boolean;
  operatorId: string;
  connectors: Connector[];
  zones: Zone[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateStationRequest {
  name: string;
  latitude: number;
  longitude: number;
  address: string;
  operatingHours?: string;
  facilities?: string[];
}

export interface UpdateStationRequest {
  name?: string;
  latitude?: number;
  longitude?: number;
  address?: string;
  operatingHours?: string;
  facilities?: string[];
  isActive?: boolean;
}

export type ConnectorStatus =
  | 'AVAILABLE'
  | 'OCCUPIED'
  | 'OFFLINE'
  | 'MAINTENANCE'
  | 'RESERVED'
  | 'FAULTED';

export type ConnectorType = 'AC_TYPE_2' | 'DC_CCS2' | 'DC_CHADEMO';

export type PricingTier = 'AC_STANDARD' | 'DC_FAST' | 'DC_ULTRA';

export interface Connector {
  id: string;
  stationId: string;
  connectorType: ConnectorType;
  powerKw: number;
  pricingTier: PricingTier;
  status: ConnectorStatus;
  ocppConnectorId?: number;
  chargePointId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateConnectorRequest {
  connectorType: ConnectorType;
  powerKw: number;
  pricingTier: PricingTier;
}

export interface UpdateConnectorRequest {
  connectorType?: ConnectorType;
  powerKw?: number;
  pricingTier?: PricingTier;
  status?: ConnectorStatus;
}

export interface Zone {
  id: string;
  name: string;
  description?: string;
  stationCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateZoneRequest {
  name: string;
  description?: string;
}

export interface AssignZoneRequest {
  zoneId: string;
}

// Booking types
export type BookingStatus = 'CONFIRMED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'CANCELLED_NO_SHOW';

export interface Booking {
  id: string;
  userId: string;
  connectorId: string;
  stationId: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  gracePeriodEnd: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBookingRequest {
  connectorId: string;
  startSlot: string;
  slotCount: number;
}

export interface WaitlistEntry {
  id: string;
  userId: string;
  stationId: string;
  connectorType: string | null;
  position: number;
  status: 'WAITING' | 'NOTIFIED' | 'EXPIRED' | 'CONVERTED';
  notifiedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface JoinWaitlistRequest {
  stationId: string;
  connectorType?: string;
}

// Charging Session types
export type SessionStatus = 'STARTING' | 'CHARGING' | 'COMPLETING' | 'COMPLETED' | 'FAILED' | 'IDLE';
export type TargetMode = 'FULL' | 'TARGET_KWH' | 'TARGET_MINUTES';

export interface ChargingSession {
  id: string;
  userId: string;
  connectorId: string;
  stationId: string;
  bookingId: string | null;
  status: SessionStatus;
  startTime: string | null;
  endTime: string | null;
  meterStart: number | null;
  meterEnd: number | null;
  currentKwh: number;
  currentPower: number;
  targetMode: TargetMode | null;
  targetValue: number | null;
  idleStartTime: string | null;
  idleFeePerMinute: number;
  totalIdleFee: number;
  createdAt: string;
  updatedAt: string;
}

export interface StartSessionRequest {
  connectorId: string;
  bookingId?: string;
  targetMode?: TargetMode;
  targetValue?: number;
}

// Discovery types
export interface NearbyStation {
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
  connectorSummary: {
    total: number;
    available: number;
    types: string[];
    maxPowerKw: number;
    pricingTiers: string[];
  };
}

export interface StationDetail {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address: string | null;
  operatingHoursStart: string | null;
  operatingHoursEnd: string | null;
  facilities: string[];
  isActive: boolean;
  connectors: {
    id: string;
    connectorType: string;
    powerKw: number;
    pricingTier: string;
    status: string;
  }[];
  connectorSummary: {
    total: number;
    available: number;
    types: string[];
    maxPowerKw: number;
    pricingTiers: string[];
  };
}

// Pricing & Payment types
export interface PricingRate {
  pricingTier: string;
  connectorType: string;
  peakRatePerKwh: number;
  offPeakRatePerKwh: number;
  currentRate: number;
  period: 'peak' | 'off-peak';
  peakHoursStart: string;
  peakHoursEnd: string;
}

export type PaymentStatus = 'PENDING' | 'COMPLETED' | 'FAILED';

export interface Payment {
  id: string;
  userId: string;
  sessionId: string;
  amount: number;
  energyCost: number;
  idleFee: number;
  status: PaymentStatus;
  providerRef: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  invoices?: { id: string; invoiceNumber: string }[];
}

export interface Invoice {
  id: string;
  paymentId: string;
  userId: string;
  invoiceNumber: string;
  energyKwh: number;
  durationMinutes: number;
  ratePerKwh: number;
  energyCost: number;
  idleFee: number;
  totalAmount: number;
  issuedAt: string;
}

export interface PaymentListResponse {
  items: Payment[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
