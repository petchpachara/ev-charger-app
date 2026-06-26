import { describe, it, expect } from 'vitest';

describe('OutboxRelayService', () => {
  it.todo('should poll PENDING events and dispatch them');
  it.todo('should mark dispatched events as DISPATCHED with timestamp');
  it.todo('should increment attempts on failure');
  it.todo('should mark event as FAILED after max attempts');
  it.todo('should stop polling on module destroy');
});
