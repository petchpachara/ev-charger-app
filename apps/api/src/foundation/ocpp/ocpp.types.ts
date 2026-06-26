/**
 * OCPP 1.6-J message type definitions.
 * OCPP-J messages are JSON arrays: [MessageType, UniqueId, Action, Payload]
 */

/** OCPP-J message types */
export enum OcppMessageType {
  CALL = 2,
  CALL_RESULT = 3,
  CALL_ERROR = 4,
}

/** OCPP 1.6 actions (client → server) */
export enum OcppAction {
  BootNotification = 'BootNotification',
  Heartbeat = 'Heartbeat',
  StatusNotification = 'StatusNotification',
  StartTransaction = 'StartTransaction',
  StopTransaction = 'StopTransaction',
  MeterValues = 'MeterValues',
  Authorize = 'Authorize',
}

/** OCPP 1.6 actions (server → client) */
export enum OcppServerAction {
  RemoteStartTransaction = 'RemoteStartTransaction',
  RemoteStopTransaction = 'RemoteStopTransaction',
  Reset = 'Reset',
}

/** OCPP CALL message: [2, uniqueId, action, payload] */
export type OcppCall = [OcppMessageType.CALL, string, string, unknown];

/** OCPP CALL_RESULT message: [3, uniqueId, payload] */
export type OcppCallResult = [OcppMessageType.CALL_RESULT, string, unknown];

/** OCPP CALL_ERROR message: [4, uniqueId, errorCode, errorDescription, errorDetails] */
export type OcppCallError = [
  OcppMessageType.CALL_ERROR,
  string,
  string,
  string,
  unknown,
];

export type OcppMessage = OcppCall | OcppCallResult | OcppCallError;

/** Connector status values per OCPP 1.6 */
export enum OcppConnectorStatus {
  Available = 'Available',
  Preparing = 'Preparing',
  Charging = 'Charging',
  SuspendedEVSE = 'SuspendedEVSE',
  SuspendedEV = 'SuspendedEV',
  Finishing = 'Finishing',
  Reserved = 'Reserved',
  Unavailable = 'Unavailable',
  Faulted = 'Faulted',
}

/** BootNotification request payload */
export interface BootNotificationRequest {
  chargePointVendor: string;
  chargePointModel: string;
  chargePointSerialNumber?: string;
  firmwareVersion?: string;
}

/** StatusNotification request payload */
export interface StatusNotificationRequest {
  connectorId: number;
  status: OcppConnectorStatus;
  errorCode: string;
  timestamp?: string;
}

/** StartTransaction request payload */
export interface StartTransactionRequest {
  connectorId: number;
  idTag: string;
  meterStart: number;
  timestamp: string;
}

/** StopTransaction request payload */
export interface StopTransactionRequest {
  transactionId: number;
  meterStop: number;
  timestamp: string;
  reason?: string;
}

/** MeterValues request payload */
export interface MeterValuesRequest {
  connectorId: number;
  transactionId?: number;
  meterValue: Array<{
    timestamp: string;
    sampledValue: Array<{
      value: string;
      measurand?: string;
      unit?: string;
    }>;
  }>;
}

/** RemoteStartTransaction request payload (server → client) */
export interface RemoteStartTransactionRequest {
  connectorId: number;
  idTag: string;
}

/** RemoteStopTransaction request payload (server → client) */
export interface RemoteStopTransactionRequest {
  transactionId: number;
}

/** Charge point connection info */
export interface ChargePointConnection {
  chargePointId: string;
  vendor?: string;
  model?: string;
  connectedAt: Date;
  lastHeartbeat: Date;
}
