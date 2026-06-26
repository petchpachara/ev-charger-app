import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { v4 as uuidv4 } from 'uuid';

import { DomainEvent } from './domain-event.interface';
import { PrismaService } from '../prisma';

/**
 * Transaction client type — matches Prisma's TransactionClient interface.
 * Defined locally to avoid dependency on Prisma generate state.
 */
export type TransactionClient = {
  outboxEvent: {
    create: (args: { data: Record<string, any> }) => Promise<any>;
  };
};

@Injectable()
export class DomainEventBus {
  constructor(
    private readonly eventEmitter: EventEmitter2,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Publish an in-process domain event (fire-and-forget).
   * Use for non-critical events like UI/real-time updates.
   */
  publish(event: DomainEvent): void {
    this.eventEmitter.emit(event.name, event);
  }

  /**
   * Publish a critical domain event via transactional outbox.
   * Writes to OutboxEvent table (within provided transaction or standalone),
   * then emits in-process for immediate subscribers.
   *
   * Use for payment/billing-related and session lifecycle events
   * that require guaranteed delivery.
   */
  async publishCritical(
    event: DomainEvent,
    tx?: TransactionClient,
  ): Promise<void> {
    const client: any = tx ?? this.prisma;

    await client.outboxEvent.create({
      data: {
        id: event.id,
        eventName: event.name,
        payload: event.payload as any,
        status: 'PENDING',
        attempts: 0,
      },
    });

    // Also emit in-process for immediate subscribers
    this.eventEmitter.emit(event.name, event);
  }

  /**
   * Helper to create a DomainEvent envelope with generated id and timestamp.
   */
  createEvent(
    name: string,
    payload: Record<string, any>,
    correlationId?: string,
  ): DomainEvent {
    return {
      id: uuidv4(),
      name,
      occurredAt: new Date().toISOString(),
      payload,
      correlationId,
    };
  }
}
