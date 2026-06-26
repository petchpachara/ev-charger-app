import { OnEvent } from '@nestjs/event-emitter';

/**
 * Decorator to subscribe a method to a domain event by name.
 * Wraps @OnEvent from @nestjs/event-emitter using the event name pattern.
 *
 * @example
 * ```ts
 * @OnDomainEvent('charging.session.ended')
 * handleSessionEnded(event: DomainEvent) { ... }
 * ```
 */
export function OnDomainEvent(eventName: string): MethodDecorator {
  return OnEvent(eventName);
}
