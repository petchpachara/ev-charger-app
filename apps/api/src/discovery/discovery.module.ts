import { Module } from '@nestjs/common';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';
import { DiscoveryRealtimeListener } from './discovery-realtime.listener';
import { RealtimeModule } from '../foundation/realtime/realtime.module';

@Module({
  imports: [RealtimeModule],
  controllers: [DiscoveryController],
  providers: [DiscoveryService, DiscoveryRealtimeListener],
  exports: [DiscoveryService],
})
export class DiscoveryModule {}
