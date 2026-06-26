import { Global, Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { DomainEventBus } from './event-bus.service';
import { OutboxRelayService } from './outbox-relay.service';

/**
 * Global EventBus module — provides DomainEventBus and outbox relay
 * to all modules without explicit imports.
 *
 * Uses EventEmitter2 for in-process event dispatch and a transactional
 * outbox pattern for critical events that require guaranteed delivery.
 */
@Global()
@Module({
  imports: [EventEmitterModule.forRoot({ wildcard: false })],
  providers: [DomainEventBus, OutboxRelayService],
  exports: [DomainEventBus],
})
export class EventBusModule {}
