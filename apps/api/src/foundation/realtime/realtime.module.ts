import { Module } from '@nestjs/common';
import { RealtimeGateway } from './realtime.gateway';
import { RealtimeService } from './realtime.service';

/**
 * RealtimeModule — provides Socket.IO WebSocket gateway with Redis adapter
 * for real-time push to clients (station status, session progress, operator alerts).
 */
@Module({
  providers: [RealtimeGateway, RealtimeService],
  exports: [RealtimeService, RealtimeGateway],
})
export class RealtimeModule {}
