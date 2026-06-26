import { Injectable, Logger } from '@nestjs/common';
import { OnDomainEvent, DomainEvent } from '../foundation/events';
import { RealtimeGateway } from '../foundation/realtime/realtime.gateway';
import { RedisService } from '../foundation/redis';

/**
 * DiscoveryRealtimeListener
 * Subscribes to station.connector.updated domain events and:
 * 1. Emits real-time status to Socket.IO room `discovery:map`
 * 2. Invalidates Redis cache keys matching `discovery:nearby:*`
 */
@Injectable()
export class DiscoveryRealtimeListener {
  private readonly logger = new Logger(DiscoveryRealtimeListener.name);

  constructor(
    private readonly realtime: RealtimeGateway,
    private readonly redis: RedisService,
  ) {}

  @OnDomainEvent('station.connector.updated')
  async handleConnectorUpdate(event: DomainEvent): Promise<void> {
    const { stationId, connectorId, status, previousStatus } = event.payload;

    this.logger.log(
      `Connector ${connectorId} status changed: ${previousStatus} → ${status}`,
    );

    // Emit to WebSocket room for real-time map updates
    this.realtime.emitToRoom('discovery:map', 'connector:status', {
      stationId,
      connectorId,
      status,
      previousStatus,
    });

    // Invalidate nearby discovery cache
    await this.invalidateNearbyCache();
  }

  /**
   * Invalidate all discovery:nearby:* cache keys using Redis SCAN
   * to avoid blocking the server with KEYS command.
   */
  private async invalidateNearbyCache(): Promise<void> {
    try {
      const client = this.redis.getClient();
      let cursor = '0';
      let deletedCount = 0;

      do {
        const [nextCursor, keys] = await client.scan(
          cursor,
          'MATCH',
          'discovery:nearby:*',
          'COUNT',
          100,
        );
        cursor = nextCursor;

        if (keys.length > 0) {
          await client.del(...keys);
          deletedCount += keys.length;
        }
      } while (cursor !== '0');

      if (deletedCount > 0) {
        this.logger.debug(`Invalidated ${deletedCount} nearby cache keys`);
      }
    } catch (error) {
      this.logger.warn(
        `Failed to invalidate nearby cache: ${(error as Error).message}`,
      );
    }
  }
}
