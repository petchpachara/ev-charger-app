/**
 * Domain event envelope — standard structure for all events
 * flowing through the DomainEventBus.
 */
export interface DomainEvent {
  /** Unique event identifier (UUID v4) */
  id: string;
  /** Event name following [domain].[entity].[action] convention */
  name: string;
  /** ISO-8601 timestamp when the event occurred */
  occurredAt: string;
  /** Event-specific data */
  payload: Record<string, any>;
  /** Optional correlation ID for request tracing */
  correlationId?: string;
}
