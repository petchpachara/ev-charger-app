import { Module } from '@nestjs/common';
import { StationController } from './station.controller';
import { StationService } from './station.service';
import { ConnectorController } from './connector.controller';
import { ConnectorService } from './connector.service';
import { ZoneController } from './zone.controller';
import { ZoneService } from './zone.service';
import { OcppStatusListener } from './ocpp-status.listener';

@Module({
  controllers: [StationController, ConnectorController, ZoneController],
  providers: [
    StationService,
    ConnectorService,
    ZoneService,
    OcppStatusListener,
  ],
  exports: [StationService, ConnectorService, ZoneService],
})
export class StationModule {}
