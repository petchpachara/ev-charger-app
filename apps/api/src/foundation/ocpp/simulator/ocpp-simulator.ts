import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { WebSocket } from 'ws';
import { v4 as uuid } from 'uuid';
import { FoundationConfigService } from '../../config';
import {
  OcppMessageType,
  OcppAction,
  OcppServerAction,
  OcppCall,
  OcppCallResult,
  OcppMessage,
  OcppConnectorStatus,
} from '../ocpp.types';

const SIMULATOR_CHARGE_POINT_ID = 'SIM-CP-001';
const OCPP_WS_URL = `ws://localhost:3001/ocpp/${SIMULATOR_CHARGE_POINT_ID}`;

/**
 * OcppSimulator — dev-only charge point simulator.
 * Only activated when OCPP_SIMULATOR_ENABLED=true.
 *
 * Simulates a charge point that:
 * - Sends BootNotification on connect
 * - Sends periodic Heartbeat (every 60s)
 * - Sends periodic StatusNotification
 * - Responds to RemoteStartTransaction / RemoteStopTransaction
 */
@Injectable()
export class OcppSimulator implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OcppSimulator.name);
  private ws: WebSocket | null = null;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private statusInterval: NodeJS.Timeout | null = null;
  private connected = false;
  private currentStatus = OcppConnectorStatus.Available;
  private currentTransactionId: number | null = null;
  private meterValue = 0;
  private reconnectTimeout: NodeJS.Timeout | null = null;

  constructor(private readonly config: FoundationConfigService) {}

  async onModuleInit(): Promise<void> {
    if (!this.config.ocppSimulatorEnabled) {
      this.logger.log('OCPP Simulator is disabled');
      return;
    }

    // Delay connection to allow OCPP gateway to start
    this.reconnectTimeout = setTimeout(() => {
      this.connect();
    }, 3000);
  }

  onModuleDestroy(): void {
    this.disconnect();
  }

  private connect(): void {
    try {
      this.ws = new WebSocket(OCPP_WS_URL, ['ocpp1.6']);

      this.ws.on('open', () => {
        this.connected = true;
        this.logger.log(
          `Simulator connected as ${SIMULATOR_CHARGE_POINT_ID}`,
        );
        this.sendBootNotification();
        this.startHeartbeat();
        this.startStatusUpdates();
      });

      this.ws.on('message', (data: Buffer) => {
        this.handleMessage(data);
      });

      this.ws.on('close', () => {
        this.connected = false;
        this.stopTimers();
        this.logger.log('Simulator disconnected');

        // Auto-reconnect after 5s
        if (this.config.ocppSimulatorEnabled) {
          this.reconnectTimeout = setTimeout(() => this.connect(), 5000);
        }
      });

      this.ws.on('error', (error: Error) => {
        this.logger.warn(`Simulator WS error: ${error.message}`);
      });
    } catch (error) {
      this.logger.error(
        `Failed to connect simulator: ${(error as Error).message}`,
      );
    }
  }

  private disconnect(): void {
    this.stopTimers();
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
  }

  private stopTimers(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.statusInterval) {
      clearInterval(this.statusInterval);
      this.statusInterval = null;
    }
  }

  private sendBootNotification(): void {
    this.sendCall(OcppAction.BootNotification, {
      chargePointVendor: 'EV-Simulator',
      chargePointModel: 'SimModel-50kW',
      chargePointSerialNumber: 'SIM-001-SN',
      firmwareVersion: '1.0.0',
    });
  }

  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      if (this.connected) {
        this.sendCall(OcppAction.Heartbeat, {});
      }
    }, 60000); // Every 60 seconds
  }

  private startStatusUpdates(): void {
    // Send initial Available status
    this.sendStatusNotification(OcppConnectorStatus.Available);

    this.statusInterval = setInterval(() => {
      if (this.connected && this.currentTransactionId) {
        // If charging, send meter values
        this.meterValue += Math.floor(Math.random() * 500) + 100; // Wh
        this.sendCall(OcppAction.MeterValues, {
          connectorId: 1,
          transactionId: this.currentTransactionId,
          meterValue: [
            {
              timestamp: new Date().toISOString(),
              sampledValue: [
                {
                  value: String(this.meterValue),
                  measurand: 'Energy.Active.Import.Register',
                  unit: 'Wh',
                },
              ],
            },
          ],
        });
      }
    }, 10000); // Every 10 seconds
  }

  private sendStatusNotification(status: OcppConnectorStatus): void {
    this.currentStatus = status;
    this.sendCall(OcppAction.StatusNotification, {
      connectorId: 1,
      status,
      errorCode: 'NoError',
      timestamp: new Date().toISOString(),
    });
  }

  private handleMessage(data: Buffer): void {
    try {
      const message = JSON.parse(data.toString()) as OcppMessage;
      const messageType = message[0];

      switch (messageType) {
        case OcppMessageType.CALL:
          this.handleServerCall(message as OcppCall);
          break;
        case OcppMessageType.CALL_RESULT:
          // Handle responses to our calls (BootNotification, etc.)
          this.handleCallResult(message as OcppCallResult);
          break;
        default:
          break;
      }
    } catch (error) {
      this.logger.error(
        `Simulator failed to parse message: ${(error as Error).message}`,
      );
    }
  }

  private handleServerCall(message: OcppCall): void {
    const [, uniqueId, action, payload] = message;

    switch (action) {
      case OcppServerAction.RemoteStartTransaction:
        this.handleRemoteStart(
          uniqueId,
          payload as { connectorId: number; idTag: string },
        );
        break;
      case OcppServerAction.RemoteStopTransaction:
        this.handleRemoteStop(
          uniqueId,
          payload as { transactionId: number },
        );
        break;
      default:
        // Send accepted for unknown commands
        this.sendCallResult(uniqueId, { status: 'Accepted' });
    }
  }

  private handleRemoteStart(
    uniqueId: string,
    payload: { connectorId: number; idTag: string },
  ): void {
    this.logger.log(
      `Simulator received RemoteStart: connector ${payload.connectorId}, idTag ${payload.idTag}`,
    );

    // Accept the remote start
    this.sendCallResult(uniqueId, { status: 'Accepted' });

    // Simulate preparing → charging transition
    setTimeout(() => {
      this.sendStatusNotification(OcppConnectorStatus.Preparing);

      setTimeout(() => {
        // Send StartTransaction
        this.meterValue = 0;
        this.sendCall(OcppAction.StartTransaction, {
          connectorId: payload.connectorId,
          idTag: payload.idTag,
          meterStart: this.meterValue,
          timestamp: new Date().toISOString(),
        });
        this.sendStatusNotification(OcppConnectorStatus.Charging);
      }, 2000);
    }, 1000);
  }

  private handleRemoteStop(
    uniqueId: string,
    payload: { transactionId: number },
  ): void {
    this.logger.log(
      `Simulator received RemoteStop: txId ${payload.transactionId}`,
    );

    // Accept the remote stop
    this.sendCallResult(uniqueId, { status: 'Accepted' });

    // Send StopTransaction after brief delay
    setTimeout(() => {
      this.sendCall(OcppAction.StopTransaction, {
        transactionId: payload.transactionId,
        meterStop: this.meterValue,
        timestamp: new Date().toISOString(),
        reason: 'Remote',
      });
      this.currentTransactionId = null;
      this.sendStatusNotification(OcppConnectorStatus.Finishing);

      setTimeout(() => {
        this.sendStatusNotification(OcppConnectorStatus.Available);
      }, 3000);
    }, 1000);
  }

  private handleCallResult(message: OcppCallResult): void {
    const [, , payload] = message;

    // If this is a StartTransaction response, store the transaction ID
    if (
      payload &&
      typeof payload === 'object' &&
      'transactionId' in (payload as Record<string, unknown>)
    ) {
      this.currentTransactionId = (payload as { transactionId: number })
        .transactionId;
      this.logger.log(
        `Simulator transaction started: ${this.currentTransactionId}`,
      );
    }
  }

  private sendCall(action: string, payload: unknown): void {
    if (!this.ws || !this.connected) return;

    const uniqueId = uuid();
    const message: OcppCall = [OcppMessageType.CALL, uniqueId, action, payload];
    this.ws.send(JSON.stringify(message));
  }

  private sendCallResult(uniqueId: string, payload: unknown): void {
    if (!this.ws || !this.connected) return;

    const message: OcppCallResult = [
      OcppMessageType.CALL_RESULT,
      uniqueId,
      payload,
    ];
    this.ws.send(JSON.stringify(message));
  }
}
