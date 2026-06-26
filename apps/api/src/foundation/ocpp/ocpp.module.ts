import { Module, OnModuleInit } from '@nestjs/common';
import { OcppGateway } from './ocpp.gateway';
import { OcppService } from './ocpp.service';
import { OcppSimulator } from './simulator/ocpp-simulator';

/**
 * OcppModule — provides OCPP 1.6-J WebSocket gateway for charge point communication.
 * Includes a dev-only simulator (activated by OCPP_SIMULATOR_ENABLED=true).
 *
 * Uses DomainEventBus (from EventBusModule, registered globally) to publish
 * OCPP-derived domain events to other modules.
 */
@Module({
  providers: [OcppGateway, OcppService, OcppSimulator],
  exports: [OcppService],
})
export class OcppModule implements OnModuleInit {
  constructor(
    private readonly gateway: OcppGateway,
    private readonly service: OcppService,
  ) {}

  onModuleInit(): void {
    // Wire gateway reference into service to avoid circular dependency
    this.service.setGateway({
      sendCall: this.gateway.sendCall.bind(this.gateway),
      getRegistry: this.gateway.getRegistry.bind(this.gateway),
      isConnected: this.gateway.isConnected.bind(this.gateway),
    });
  }
}
