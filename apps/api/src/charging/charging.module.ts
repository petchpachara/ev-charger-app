import { Module } from '@nestjs/common';
import { RealtimeModule } from '../foundation/realtime';
import { ChargingController } from './charging.controller';
import { ChargingSessionService } from './charging.service';
import { SessionSimulator } from './session-simulator';

@Module({
  imports: [RealtimeModule],
  controllers: [ChargingController],
  providers: [ChargingSessionService, SessionSimulator],
  exports: [ChargingSessionService],
})
export class ChargingModule {}
