import { Injectable, Logger } from '@nestjs/common';
import { DomainEventBus } from '../events';
import {
  OcppServerAction,
  OcppConnectorStatus,
  ChargePointConnection,
  BootNotificationRequest,
  StatusNotificationRequest,
  StartTransactionRequest,
  StopTransactionRequest,
  MeterValuesRequest,
  RemoteStartTransactionRequest,
  RemoteStopTransactionRequest,
} from './ocpp.types';

/**
 * OcppService — handles OCPP 1.6-J message processing and publishes
 * domain events via DomainEventBus. Provides remoteStart/remoteStop commands.
 *
 * Acts as Anti-Corruption Layer: translates OCPP protocol details
 * into domain events that other modules can consume.
 */
@Injectable()
export class OcppService {
  private readonly logger = new Logger(OcppService.name);

  /** Transaction ID counter (in production, use DB sequence) */
  private transactionIdCounter = 1;

  /** Reference to gateway (set via setter to avoid circular dep) */
  private gateway!: {
    sendCall: (
      chargePointId: string,
      action: string,
      payload: unknown,
    ) => Promise<unknown>;
    getRegistry: () => Map<string, ChargePointConnection>;
    isConnected: (chargePointId: string) => boolean;
  };

  constructor(private readonly eventBus: DomainEventBus) {}

  /**
   * Set gateway reference (called by OcppModule to avoid circular dependency)
   */
  setGateway(gateway: OcppService['gateway']): void {
    this.gateway = gateway;
  }

  /**
   * Handle BootNotification from charge point
   */
  handleBootNotification(
    chargePointId: string,
    payload: BootNotificationRequest,
  ): { status: string; currentTime: string; interval: number } {
    this.logger.log(
      `BootNotification from ${chargePointId}: ${payload.chargePointVendor} ${payload.chargePointModel}`,
    );

    this.eventBus.publish(
      this.eventBus.createEvent('ocpp.chargePoint.booted', {
        chargePointId,
        vendor: payload.chargePointVendor,
        model: payload.chargePointModel,
        serialNumber: payload.chargePointSerialNumber,
        firmwareVersion: payload.firmwareVersion,
      }),
    );

    return {
      status: 'Accepted',
      currentTime: new Date().toISOString(),
      interval: 60, // heartbeat interval in seconds
    };
  }

  /**
   * Handle Heartbeat from charge point
   */
  handleHeartbeat(chargePointId: string): { currentTime: string } {
    this.logger.debug(`Heartbeat from ${chargePointId}`);

    this.eventBus.publish(
      this.eventBus.createEvent('ocpp.chargePoint.heartbeat', {
        chargePointId,
      }),
    );

    return { currentTime: new Date().toISOString() };
  }

  /**
   * Handle StatusNotification from charge point
   */
  handleStatusNotification(
    chargePointId: string,
    payload: StatusNotificationRequest,
  ): Record<string, never> {
    this.logger.log(
      `StatusNotification from ${chargePointId}: connector ${payload.connectorId} → ${payload.status}`,
    );

    const eventName =
      payload.status === OcppConnectorStatus.Available
        ? 'station.connector.available'
        : payload.status === OcppConnectorStatus.Faulted
          ? 'station.connector.faulted'
          : 'station.connector.statusChanged';

    this.eventBus.publish(
      this.eventBus.createEvent(eventName, {
        chargePointId,
        connectorId: payload.connectorId,
        status: payload.status,
        errorCode: payload.errorCode,
        timestamp: payload.timestamp || new Date().toISOString(),
      }),
    );

    return {};
  }

  /**
   * Handle StartTransaction from charge point
   */
  handleStartTransaction(
    chargePointId: string,
    payload: StartTransactionRequest,
  ): { transactionId: number; idTagInfo: { status: string } } {
    const transactionId = this.transactionIdCounter++;

    this.logger.log(
      `StartTransaction from ${chargePointId}: connector ${payload.connectorId}, idTag ${payload.idTag}, txId ${transactionId}`,
    );

    this.eventBus.publish(
      this.eventBus.createEvent('charging.session.started', {
        chargePointId,
        connectorId: payload.connectorId,
        transactionId,
        idTag: payload.idTag,
        meterStart: payload.meterStart,
        timestamp: payload.timestamp,
      }),
    );

    return {
      transactionId,
      idTagInfo: { status: 'Accepted' },
    };
  }

  /**
   * Handle StopTransaction from charge point
   */
  handleStopTransaction(
    chargePointId: string,
    payload: StopTransactionRequest,
  ): { idTagInfo: { status: string } } {
    this.logger.log(
      `StopTransaction from ${chargePointId}: txId ${payload.transactionId}, meterStop ${payload.meterStop}`,
    );

    this.eventBus.publish(
      this.eventBus.createEvent('charging.session.stopped', {
        chargePointId,
        transactionId: payload.transactionId,
        meterStop: payload.meterStop,
        reason: payload.reason || 'Local',
        timestamp: payload.timestamp,
      }),
    );

    return {
      idTagInfo: { status: 'Accepted' },
    };
  }

  /**
   * Handle MeterValues from charge point
   */
  handleMeterValues(
    chargePointId: string,
    payload: MeterValuesRequest,
  ): Record<string, never> {
    this.logger.debug(
      `MeterValues from ${chargePointId}: connector ${payload.connectorId}`,
    );

    this.eventBus.publish(
      this.eventBus.createEvent('charging.session.meterValues', {
        chargePointId,
        connectorId: payload.connectorId,
        transactionId: payload.transactionId,
        meterValue: payload.meterValue,
      }),
    );

    return {};
  }

  /**
   * Handle charge point disconnect
   */
  handleDisconnect(chargePointId: string): void {
    this.logger.warn(`Charge point disconnected: ${chargePointId}`);

    this.eventBus.publish(
      this.eventBus.createEvent('station.connector.offline', {
        chargePointId,
      }),
    );
  }

  /**
   * Send RemoteStartTransaction to a charge point
   */
  async remoteStart(
    chargePointId: string,
    connectorId: number,
    idTag: string,
  ): Promise<{ status: string }> {
    if (!this.gateway?.isConnected(chargePointId)) {
      throw new Error(`Charge point ${chargePointId} is not connected`);
    }

    const payload: RemoteStartTransactionRequest = { connectorId, idTag };

    const result = (await this.gateway.sendCall(
      chargePointId,
      OcppServerAction.RemoteStartTransaction,
      payload,
    )) as { status: string };

    this.logger.log(
      `RemoteStart sent to ${chargePointId}: connector ${connectorId}, result: ${result.status}`,
    );

    return result;
  }

  /**
   * Send RemoteStopTransaction to a charge point
   */
  async remoteStop(
    chargePointId: string,
    transactionId: number,
  ): Promise<{ status: string }> {
    if (!this.gateway?.isConnected(chargePointId)) {
      throw new Error(`Charge point ${chargePointId} is not connected`);
    }

    const payload: RemoteStopTransactionRequest = { transactionId };

    const result = (await this.gateway.sendCall(
      chargePointId,
      OcppServerAction.RemoteStopTransaction,
      payload,
    )) as { status: string };

    this.logger.log(
      `RemoteStop sent to ${chargePointId}: txId ${transactionId}, result: ${result.status}`,
    );

    return result;
  }

  /**
   * Get all connected charge points
   */
  getConnectedChargePoints(): ChargePointConnection[] {
    if (!this.gateway) return [];
    return Array.from(this.gateway.getRegistry().values());
  }
}
