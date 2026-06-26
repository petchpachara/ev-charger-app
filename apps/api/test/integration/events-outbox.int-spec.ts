import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { OutboxRelayService } from '../../src/foundation/events/outbox-relay.service';
import { DomainEventBus } from '../../src/foundation/events/event-bus.service';
import { PrismaService } from '../../src/foundation/prisma';

/**
 * Integration tests for EventBus + Outbox Relay
 *
 * These tests validate the outbox pattern end-to-end:
 * - Critical events written to outbox are picked up by the relay
 * - Failed dispatches are retried
 * - Events exceeding max attempts are marked FAILED (dead-letter)
 */
describe('Events Outbox Integration', () => {
  let module: TestingModule;
  let outboxRelay: OutboxRelayService;
  let eventBus: DomainEventBus;
  let eventEmitter: EventEmitter2;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = {
      outboxEvent: {
        create: vi.fn().mockResolvedValue(undefined),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue(undefined),
      },
    };

    module = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot({ wildcard: false })],
      providers: [
        DomainEventBus,
        OutboxRelayService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    // Get references before init (lifecycle hooks)
    outboxRelay = module.get(OutboxRelayService);
    eventBus = module.get(DomainEventBus);
    eventEmitter = module.get(EventEmitter2);

    // Initialize the module (triggers onModuleInit → starts polling)
    await module.init();

    // Immediately stop the polling to control test execution manually
    outboxRelay.stopPolling();

    // Reset mocks after any calls from init-time polling
    vi.clearAllMocks();
    mockPrisma.outboxEvent.findMany.mockResolvedValue([]);
    mockPrisma.outboxEvent.update.mockResolvedValue(undefined);
    mockPrisma.outboxEvent.create.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    outboxRelay.stopPolling();
    await module?.close();
  });

  describe('Outbox relay picks up PENDING → DISPATCHED', () => {
    it('should dispatch pending events and mark them as DISPATCHED', async () => {
      const pendingEvent = {
        id: '550e8400-e29b-41d4-a716-446655440001',
        eventName: 'charging.session.ended',
        payload: { sessionId: 'sess-1', energyKwh: 30 },
        attempts: 0,
        status: 'PENDING',
        createdAt: new Date('2024-01-01T00:00:00Z'),
        dispatchedAt: null,
      };

      mockPrisma.outboxEvent.findMany.mockResolvedValueOnce([pendingEvent]);

      const emitted: any[] = [];
      eventEmitter.on('charging.session.ended', (event: any) => {
        emitted.push(event);
      });

      await outboxRelay.processOutbox();

      // Event should have been emitted
      expect(emitted).toHaveLength(1);
      expect(emitted[0].name).toBe('charging.session.ended');
      expect(emitted[0].payload).toEqual({
        sessionId: 'sess-1',
        energyKwh: 30,
      });

      // Should be marked as DISPATCHED
      expect(mockPrisma.outboxEvent.update).toHaveBeenCalledWith({
        where: { id: pendingEvent.id },
        data: {
          status: 'DISPATCHED',
          dispatchedAt: expect.any(Date),
        },
      });
    });

    it('should process multiple pending events in order', async () => {
      const events = [
        {
          id: 'evt-1',
          eventName: 'charging.session.started',
          payload: { sessionId: 'sess-1' },
          attempts: 0,
          status: 'PENDING',
          createdAt: new Date('2024-01-01T00:00:00Z'),
          dispatchedAt: null,
        },
        {
          id: 'evt-2',
          eventName: 'charging.session.ended',
          payload: { sessionId: 'sess-1' },
          attempts: 0,
          status: 'PENDING',
          createdAt: new Date('2024-01-01T00:01:00Z'),
          dispatchedAt: null,
        },
      ];

      mockPrisma.outboxEvent.findMany.mockResolvedValueOnce(events);

      await outboxRelay.processOutbox();

      expect(mockPrisma.outboxEvent.update).toHaveBeenCalledTimes(2);
      expect(mockPrisma.outboxEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'evt-1' } }),
      );
      expect(mockPrisma.outboxEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'evt-2' } }),
      );
    });
  });

  describe('Retry: failed dispatch increments attempts', () => {
    it('should increment attempts when dispatch fails', async () => {
      const pendingEvent = {
        id: 'evt-fail-1',
        eventName: 'payment.charge.failed',
        payload: { chargeId: 'chg-1' },
        attempts: 2,
        status: 'PENDING',
        createdAt: new Date(),
        dispatchedAt: null,
      };

      mockPrisma.outboxEvent.findMany.mockResolvedValueOnce([pendingEvent]);

      // Make the emit throw to simulate dispatch failure
      vi.spyOn(eventEmitter, 'emit').mockImplementationOnce(() => {
        throw new Error('Dispatch failed');
      });

      await outboxRelay.processOutbox();

      expect(mockPrisma.outboxEvent.update).toHaveBeenCalledWith({
        where: { id: 'evt-fail-1' },
        data: {
          attempts: 3,
          status: 'PENDING', // Still pending, can retry
        },
      });
    });
  });

  describe('Dead letter: attempts >= 5 → FAILED', () => {
    it('should mark event as FAILED when attempts reach max (5)', async () => {
      const pendingEvent = {
        id: 'evt-dead-1',
        eventName: 'payment.refund.requested',
        payload: { refundId: 'ref-1' },
        attempts: 4, // Next failure will be attempt #5
        status: 'PENDING',
        createdAt: new Date(),
        dispatchedAt: null,
      };

      mockPrisma.outboxEvent.findMany.mockResolvedValueOnce([pendingEvent]);

      // Force dispatch failure
      vi.spyOn(eventEmitter, 'emit').mockImplementationOnce(() => {
        throw new Error('Persistent failure');
      });

      await outboxRelay.processOutbox();

      expect(mockPrisma.outboxEvent.update).toHaveBeenCalledWith({
        where: { id: 'evt-dead-1' },
        data: {
          attempts: 5,
          status: 'FAILED', // Dead-lettered
        },
      });
    });

    it('should mark event as FAILED when already at max attempts', async () => {
      const pendingEvent = {
        id: 'evt-dead-2',
        eventName: 'station.alert.critical',
        payload: { stationId: 'st-1' },
        attempts: 5, // Already at max
        status: 'PENDING',
        createdAt: new Date(),
        dispatchedAt: null,
      };

      mockPrisma.outboxEvent.findMany.mockResolvedValueOnce([pendingEvent]);

      vi.spyOn(eventEmitter, 'emit').mockImplementationOnce(() => {
        throw new Error('Still failing');
      });

      await outboxRelay.processOutbox();

      expect(mockPrisma.outboxEvent.update).toHaveBeenCalledWith({
        where: { id: 'evt-dead-2' },
        data: {
          attempts: 6,
          status: 'FAILED',
        },
      });
    });
  });

  describe('End-to-end: publishCritical → relay dispatch', () => {
    it('should write to outbox via publishCritical and be picked up by relay', async () => {
      // Step 1: Publish a critical event
      const event = eventBus.createEvent('charging.session.ended', {
        sessionId: 'sess-e2e',
        energyKwh: 42,
      });

      await eventBus.publishCritical(event);

      // Verify outbox write
      expect(mockPrisma.outboxEvent.create).toHaveBeenCalledWith({
        data: {
          id: event.id,
          eventName: 'charging.session.ended',
          payload: { sessionId: 'sess-e2e', energyKwh: 42 },
          status: 'PENDING',
          attempts: 0,
        },
      });

      // Step 2: Simulate relay picking it up
      mockPrisma.outboxEvent.findMany.mockResolvedValueOnce([
        {
          id: event.id,
          eventName: 'charging.session.ended',
          payload: { sessionId: 'sess-e2e', energyKwh: 42 },
          attempts: 0,
          status: 'PENDING',
          createdAt: new Date(),
          dispatchedAt: null,
        },
      ]);

      const relayEmitted: any[] = [];
      eventEmitter.on('charging.session.ended', (e: any) => {
        relayEmitted.push(e);
      });

      await outboxRelay.processOutbox();

      expect(relayEmitted).toHaveLength(1);
      expect(relayEmitted[0].id).toBe(event.id);
      expect(mockPrisma.outboxEvent.update).toHaveBeenCalledWith({
        where: { id: event.id },
        data: {
          status: 'DISPATCHED',
          dispatchedAt: expect.any(Date),
        },
      });
    });
  });
});
