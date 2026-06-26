import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DomainEventBus } from './event-bus.service';
import { DomainEvent } from './domain-event.interface';

describe('DomainEventBus', () => {
  let eventBus: DomainEventBus;
  let eventEmitter: EventEmitter2;
  let prismaService: any;

  beforeEach(() => {
    eventEmitter = new EventEmitter2();
    vi.spyOn(eventEmitter, 'emit');

    prismaService = {
      outboxEvent: {
        create: vi.fn().mockResolvedValue(undefined),
      },
    };

    eventBus = new DomainEventBus(eventEmitter, prismaService);
  });

  describe('publish', () => {
    it('should emit the event via EventEmitter2', () => {
      const event: DomainEvent = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'charging.session.started',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: { sessionId: 'sess-1' },
      };

      eventBus.publish(event);

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'charging.session.started',
        event,
      );
    });

    it('should emit with correlation ID when provided', () => {
      const event: DomainEvent = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        name: 'station.connector.offline',
        occurredAt: '2024-01-01T00:00:00.000Z',
        payload: { connectorId: 'conn-1' },
        correlationId: 'req-abc',
      };

      eventBus.publish(event);

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'station.connector.offline',
        event,
      );
    });
  });

  describe('publishCritical', () => {
    it('should write to outbox table and emit in-process', async () => {
      const event: DomainEvent = {
        id: '123e4567-e89b-12d3-a456-426614174002',
        name: 'charging.session.ended',
        occurredAt: '2024-01-01T01:00:00.000Z',
        payload: { sessionId: 'sess-2', energyKwh: 25.5 },
      };

      await eventBus.publishCritical(event);

      expect(prismaService.outboxEvent.create).toHaveBeenCalledWith({
        data: {
          id: event.id,
          eventName: event.name,
          payload: event.payload,
          status: 'PENDING',
          attempts: 0,
        },
      });

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'charging.session.ended',
        event,
      );
    });

    it('should use provided transaction client for outbox write', async () => {
      const txClient = {
        outboxEvent: {
          create: vi.fn().mockResolvedValue(undefined),
        },
      };

      const event: DomainEvent = {
        id: '123e4567-e89b-12d3-a456-426614174003',
        name: 'payment.charge.completed',
        occurredAt: '2024-01-01T02:00:00.000Z',
        payload: { chargeId: 'chg-1', amount: 150 },
      };

      await eventBus.publishCritical(event, txClient as any);

      // Should use the tx client, NOT the prisma service directly
      expect(txClient.outboxEvent.create).toHaveBeenCalledWith({
        data: {
          id: event.id,
          eventName: event.name,
          payload: event.payload,
          status: 'PENDING',
          attempts: 0,
        },
      });
      expect(prismaService.outboxEvent.create).not.toHaveBeenCalled();
    });
  });

  describe('createEvent', () => {
    it('should create event with generated id and timestamp', () => {
      const event = eventBus.createEvent('charging.session.started', {
        sessionId: 'sess-1',
      });

      expect(event.id).toBeDefined();
      expect(event.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      expect(event.name).toBe('charging.session.started');
      expect(event.occurredAt).toBeDefined();
      expect(new Date(event.occurredAt).toISOString()).toBe(event.occurredAt);
      expect(event.payload).toEqual({ sessionId: 'sess-1' });
      expect(event.correlationId).toBeUndefined();
    });

    it('should include correlationId when provided', () => {
      const event = eventBus.createEvent(
        'station.connector.available',
        { connectorId: 'conn-1' },
        'correlation-xyz',
      );

      expect(event.correlationId).toBe('correlation-xyz');
    });
  });
});
