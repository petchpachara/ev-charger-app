import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { PrismaService } from '../prisma';
import { DomainEvent } from './domain-event.interface';

const DEFAULT_POLL_INTERVAL_MS = 1000;
const DEFAULT_BATCH_SIZE = 10;
const MAX_ATTEMPTS = 5;

/**
 * Outbox relay — background poller that picks up PENDING outbox events,
 * dispatches them via EventEmitter2, and marks them DISPATCHED.
 *
 * Failed dispatches increment the attempt counter.
 * Events exceeding MAX_ATTEMPTS are marked FAILED (dead-letter).
 */
@Injectable()
export class OutboxRelayService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxRelayService.name);
  private intervalHandle: ReturnType<typeof setInterval> | null = null;

  /** Configurable poll interval (ms). Override in tests via constructor or env. */
  private readonly pollIntervalMs: number;
  private readonly batchSize: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.pollIntervalMs =
      Number(process.env.OUTBOX_POLL_INTERVAL_MS) || DEFAULT_POLL_INTERVAL_MS;
    this.batchSize =
      Number(process.env.OUTBOX_BATCH_SIZE) || DEFAULT_BATCH_SIZE;
  }

  onModuleInit(): void {
    this.startPolling();
  }

  onModuleDestroy(): void {
    this.stopPolling();
  }

  /** Start the background polling loop */
  startPolling(): void {
    if (this.intervalHandle) return;
    this.intervalHandle = setInterval(
      () => void this.processOutbox(),
      this.pollIntervalMs,
    );
    this.logger.log(
      `Outbox relay started (interval=${this.pollIntervalMs}ms, batch=${this.batchSize})`,
    );
  }

  /** Stop the background polling loop */
  stopPolling(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
      this.logger.log('Outbox relay stopped');
    }
  }

  /** Process a batch of pending outbox events */
  async processOutbox(): Promise<void> {
    try {
      const pendingEvents = await this.prisma.outboxEvent.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'asc' },
        take: this.batchSize,
      });

      for (const record of pendingEvents) {
        await this.dispatchEvent(record);
      }
    } catch (error) {
      this.logger.error('Outbox relay processing error', error);
    }
  }

  private async dispatchEvent(
    record: {
      id: string;
      eventName: string;
      payload: any;
      attempts: number;
    },
  ): Promise<void> {
    try {
      const event: DomainEvent = {
        id: record.id,
        name: record.eventName,
        occurredAt: new Date().toISOString(),
        payload: record.payload as Record<string, any>,
      };

      this.eventEmitter.emit(event.name, event);

      await this.prisma.outboxEvent.update({
        where: { id: record.id },
        data: {
          status: 'DISPATCHED',
          dispatchedAt: new Date(),
        },
      });
    } catch (error) {
      const newAttempts = record.attempts + 1;
      const newStatus = newAttempts >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING';

      await this.prisma.outboxEvent.update({
        where: { id: record.id },
        data: {
          attempts: newAttempts,
          status: newStatus,
        },
      });

      this.logger.warn(
        `Outbox dispatch failed for event ${record.id} (attempt ${newAttempts}/${MAX_ATTEMPTS})`,
        error,
      );
    }
  }
}
