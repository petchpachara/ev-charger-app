import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { WebSocketServer, WebSocket } from 'ws';
import { IncomingMessage } from 'http';
import { v4 as uuid } from 'uuid';
import {
  OcppMessageType,
  OcppAction,
  OcppCall,
  OcppCallResult,
  OcppMessage,
  ChargePointConnection,
  BootNotificationRequest,
  StatusNotificationRequest,
  StartTransactionRequest,
  StopTransactionRequest,
  MeterValuesRequest,
} from './ocpp.types';
import { OcppService } from './ocpp.service';

const OCPP_PORT = 3001;
const OCPP_PATH = '/ocpp';

/**
 * OcppGateway — raw WebSocket server (ws library) on port 3001
 * that manages charge point connections and parses OCPP 1.6-J messages.
 *
 * Connection URL pattern: ws://host:3001/ocpp/{chargePointId}
 */
@Injectable()
export class OcppGateway implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OcppGateway.name);
  private wss!: WebSocketServer;

  /** Map of chargePointId → WebSocket */
  private connections = new Map<string, WebSocket>();

  /** Map of chargePointId → connection info */
  private registry = new Map<string, ChargePointConnection>();

  /** Map of pending CALL requests (uniqueId → resolve/reject) */
  private pendingCalls = new Map<
    string,
    { resolve: (payload: unknown) => void; reject: (err: Error) => void }
  >();

  constructor(private readonly ocppService: OcppService) {}

  onModuleInit(): void {
    this.wss = new WebSocketServer({
      port: OCPP_PORT,
    });

    this.wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      // Only accept connections under the OCPP path: /ocpp/{chargePointId}
      if (!(req.url || '').startsWith(`${OCPP_PATH}/`)) {
        ws.close(1008, 'Invalid OCPP path');
        return;
      }
      this.handleConnection(ws, req);
    });

    this.logger.log(
      `OCPP WebSocket server started on port ${OCPP_PORT}${OCPP_PATH}`,
    );
  }

  onModuleDestroy(): void {
    // Close all connections
    for (const [id, ws] of this.connections) {
      ws.close(1001, 'Server shutting down');
      this.connections.delete(id);
      this.registry.delete(id);
    }
    this.wss?.close();
    this.logger.log('OCPP WebSocket server stopped');
  }

  private handleConnection(ws: WebSocket, req: IncomingMessage): void {
    // Extract chargePointId from URL path: /ocpp/{chargePointId}
    const url = req.url || '';
    const pathParts = url.replace(OCPP_PATH, '').split('/').filter(Boolean);
    const chargePointId = pathParts[0] || `unknown-${uuid().slice(0, 8)}`;

    this.connections.set(chargePointId, ws);
    this.registry.set(chargePointId, {
      chargePointId,
      connectedAt: new Date(),
      lastHeartbeat: new Date(),
    });

    this.logger.log(`Charge point connected: ${chargePointId}`);

    ws.on('message', (data: Buffer) => {
      this.handleMessage(chargePointId, data);
    });

    ws.on('close', () => {
      this.connections.delete(chargePointId);
      this.registry.delete(chargePointId);
      this.logger.log(`Charge point disconnected: ${chargePointId}`);
      this.ocppService.handleDisconnect(chargePointId);
    });

    ws.on('error', (error: Error) => {
      this.logger.error(
        `WebSocket error for ${chargePointId}: ${error.message}`,
      );
    });
  }

  private handleMessage(chargePointId: string, data: Buffer): void {
    try {
      const message = JSON.parse(data.toString()) as OcppMessage;
      const messageType = message[0];

      switch (messageType) {
        case OcppMessageType.CALL:
          this.handleCall(chargePointId, message as OcppCall);
          break;
        case OcppMessageType.CALL_RESULT:
          this.handleCallResult(message as OcppCallResult);
          break;
        case OcppMessageType.CALL_ERROR:
          this.handleCallError(message);
          break;
        default:
          this.logger.warn(
            `Unknown message type from ${chargePointId}: ${messageType}`,
          );
      }
    } catch (error) {
      this.logger.error(
        `Failed to parse OCPP message from ${chargePointId}: ${(error as Error).message}`,
      );
    }
  }

  private handleCall(chargePointId: string, message: OcppCall): void {
    const [, uniqueId, action, payload] = message;

    this.logger.debug(
      `OCPP CALL from ${chargePointId}: ${action} (${uniqueId})`,
    );

    let response: unknown;

    switch (action) {
      case OcppAction.BootNotification:
        response = this.ocppService.handleBootNotification(
          chargePointId,
          payload as BootNotificationRequest,
        );
        break;

      case OcppAction.Heartbeat:
        response = this.ocppService.handleHeartbeat(chargePointId);
        break;

      case OcppAction.StatusNotification:
        response = this.ocppService.handleStatusNotification(
          chargePointId,
          payload as StatusNotificationRequest,
        );
        break;

      case OcppAction.StartTransaction:
        response = this.ocppService.handleStartTransaction(
          chargePointId,
          payload as StartTransactionRequest,
        );
        break;

      case OcppAction.StopTransaction:
        response = this.ocppService.handleStopTransaction(
          chargePointId,
          payload as StopTransactionRequest,
        );
        break;

      case OcppAction.MeterValues:
        response = this.ocppService.handleMeterValues(
          chargePointId,
          payload as MeterValuesRequest,
        );
        break;

      default:
        this.logger.warn(`Unhandled OCPP action: ${action}`);
        response = {};
    }

    // Send CALL_RESULT
    this.sendCallResult(chargePointId, uniqueId, response);
  }

  private handleCallResult(message: OcppCallResult): void {
    const [, uniqueId, payload] = message;
    const pending = this.pendingCalls.get(uniqueId);
    if (pending) {
      pending.resolve(payload);
      this.pendingCalls.delete(uniqueId);
    }
  }

  private handleCallError(message: OcppMessage): void {
    const [, uniqueId, errorCode, errorDescription] = message as [
      number,
      string,
      string,
      string,
      unknown,
    ];
    const pending = this.pendingCalls.get(uniqueId);
    if (pending) {
      pending.reject(new Error(`OCPP Error ${errorCode}: ${errorDescription}`));
      this.pendingCalls.delete(uniqueId);
    }
  }

  /**
   * Send a CALL_RESULT to a charge point
   */
  private sendCallResult(
    chargePointId: string,
    uniqueId: string,
    payload: unknown,
  ): void {
    const ws = this.connections.get(chargePointId);
    if (!ws) return;

    const message: OcppCallResult = [
      OcppMessageType.CALL_RESULT,
      uniqueId,
      payload,
    ];
    ws.send(JSON.stringify(message));
  }

  /**
   * Send a CALL to a charge point and wait for response
   */
  async sendCall(
    chargePointId: string,
    action: string,
    payload: unknown,
    timeoutMs = 30000,
  ): Promise<unknown> {
    const ws = this.connections.get(chargePointId);
    if (!ws) {
      throw new Error(`Charge point ${chargePointId} not connected`);
    }

    const uniqueId = uuid();
    const message: OcppCall = [OcppMessageType.CALL, uniqueId, action, payload];

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingCalls.delete(uniqueId);
        reject(
          new Error(
            `OCPP call timeout for ${action} to ${chargePointId} (${timeoutMs}ms)`,
          ),
        );
      }, timeoutMs);

      this.pendingCalls.set(uniqueId, {
        resolve: (result) => {
          clearTimeout(timer);
          resolve(result);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });

      ws.send(JSON.stringify(message));
    });
  }

  /**
   * Get a connected charge point's WebSocket
   */
  getConnection(chargePointId: string): WebSocket | undefined {
    return this.connections.get(chargePointId);
  }

  /**
   * Get connection registry (all connected charge points)
   */
  getRegistry(): Map<string, ChargePointConnection> {
    return this.registry;
  }

  /**
   * Check if a charge point is connected
   */
  isConnected(chargePointId: string): boolean {
    return this.connections.has(chargePointId);
  }
}
