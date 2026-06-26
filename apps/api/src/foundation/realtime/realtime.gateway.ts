import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { verify, JwtPayload } from 'jsonwebtoken';
import { RedisService } from '../redis';
import { FoundationConfigService } from '../config';

/**
 * RealtimeGateway — Socket.IO WebSocket gateway with Redis adapter
 * for horizontal scaling, JWT auth on handshake, and room support.
 *
 * Rooms pattern:
 *   - station:{id} — station status updates
 *   - session:{id} — charging session progress
 *   - operator:{id} — operator dashboard
 */
@WebSocketGateway({
  namespace: '/ws',
  cors: { origin: '*' },
  transports: ['websocket', 'polling'],
})
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly redisService: RedisService,
    private readonly config: FoundationConfigService,
  ) {}

  afterInit(_server: unknown): void {
    // Configure Redis adapter for multi-instance scaling
    // Use the @WebSocketServer() decorated server (available after init)
    try {
      const pubClient = this.redisService.getClient();
      const subClient = this.redisService.getSubscriberClient();

      this.server.adapter(createAdapter(pubClient, subClient) as any);
      this.logger.log('RealtimeGateway initialized with Redis adapter');
    } catch (error) {
      this.logger.warn(
        `Redis adapter setup failed: ${(error as Error).message}. Real-time will work without clustering.`,
      );
    }
  }

  handleConnection(client: Socket): void {
    try {
      const token =
        (client.handshake.query?.token as string) ||
        client.handshake.auth?.token;

      if (!token) {
        this.logger.warn(`Client ${client.id} connected without token`);
        client.disconnect(true);
        return;
      }

      const payload = verify(token, this.config.jwtAccessSecret) as JwtPayload & {
        sub: string;
        role: string;
      };

      // Attach user info to socket data
      client.data.userId = payload.sub;
      client.data.role = payload.role;

      this.logger.log(
        `Client connected: ${client.id} (user: ${payload.sub})`,
      );
    } catch (error) {
      this.logger.warn(
        `Client ${client.id} failed JWT auth: ${(error as Error).message}`,
      );
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  /**
   * Join a room (e.g., station:{id}, session:{id}, operator:{id})
   */
  joinRoom(clientId: string, room: string): void {
    const sockets = this.server.sockets;
    const socket = sockets.sockets.get(clientId);
    if (socket) {
      socket.join(room);
      this.logger.debug(`Client ${clientId} joined room: ${room}`);
    }
  }

  /**
   * Emit an event to all clients in a specific room
   */
  emitToRoom(room: string, event: string, payload: unknown): void {
    this.server.to(room).emit(event, payload);
  }
}
