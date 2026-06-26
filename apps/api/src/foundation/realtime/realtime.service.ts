import { Injectable } from '@nestjs/common';
import { RealtimeGateway } from './realtime.gateway';

/**
 * RealtimeService — provides a clean API for domain modules
 * to emit events to connected WebSocket clients via rooms.
 *
 * Room patterns:
 *   - station:{id}  — charger status, availability updates
 *   - session:{id}  — charging progress, meter values
 *   - operator:{id} — dashboard alerts, network overview
 */
@Injectable()
export class RealtimeService {
  constructor(private readonly gateway: RealtimeGateway) {}

  /**
   * Emit an event to all clients in a room
   */
  emitToRoom(room: string, event: string, payload: unknown): void {
    this.gateway.emitToRoom(room, event, payload);
  }

  /**
   * Emit station status update to station room subscribers
   */
  emitStationUpdate(stationId: string, event: string, payload: unknown): void {
    this.emitToRoom(`station:${stationId}`, event, payload);
  }

  /**
   * Emit session progress to session room subscribers
   */
  emitSessionUpdate(sessionId: string, event: string, payload: unknown): void {
    this.emitToRoom(`session:${sessionId}`, event, payload);
  }

  /**
   * Emit operator dashboard update
   */
  emitOperatorUpdate(
    operatorId: string,
    event: string,
    payload: unknown,
  ): void {
    this.emitToRoom(`operator:${operatorId}`, event, payload);
  }
}
