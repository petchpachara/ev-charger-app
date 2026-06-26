import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SessionSimulator } from '../session-simulator';

// Mock PrismaService
const mockPrisma = {
  connector: {
    update: vi.fn(),
  },
  chargingSession: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
};

// Mock EventBus
const mockEventBus = {
  createEvent: vi.fn().mockReturnValue({ id: 'evt-1', name: 'test', payload: {} }),
  publish: vi.fn(),
};

// Mock RealtimeGateway
const mockRealtime = {
  emitToRoom: vi.fn(),
};

describe('SessionSimulator', () => {
  let simulator: SessionSimulator;

  beforeEach(() => {
    vi.clearAllMocks();
    simulator = new SessionSimulator(
      mockPrisma as any,
      mockEventBus as any,
      mockRealtime as any,
    );
  });

  describe('simulateMeterValues', () => {
    it('should increment currentKwh and emit real-time update', async () => {
      const session = {
        id: 'session-1',
        userId: 'user-1',
        currentPower: 50, // 50 kW
        currentKwh: 10,
        startTime: new Date(Date.now() - 600000), // 10 min ago
      };
      mockPrisma.chargingSession.findMany.mockResolvedValue([session]);
      mockPrisma.chargingSession.update.mockResolvedValue({});

      await simulator.simulateMeterValues();

      // Expected increment: 50 * 5 / 3600 = 0.0694 kWh
      const expectedKwh = 10 + (50 * 5) / 3600;

      expect(mockPrisma.chargingSession.update).toHaveBeenCalledWith({
        where: { id: 'session-1' },
        data: { currentKwh: expectedKwh },
      });

      expect(mockRealtime.emitToRoom).toHaveBeenCalledWith(
        'session:session-1',
        'session:progress',
        expect.objectContaining({
          sessionId: 'session-1',
          currentPower: 50,
        }),
      );
    });

    it('should handle empty list of charging sessions', async () => {
      mockPrisma.chargingSession.findMany.mockResolvedValue([]);

      await simulator.simulateMeterValues();

      expect(mockPrisma.chargingSession.update).not.toHaveBeenCalled();
      expect(mockRealtime.emitToRoom).not.toHaveBeenCalled();
    });
  });

  describe('checkAutoStop', () => {
    it('should auto-stop session when TARGET_KWH reached', async () => {
      const session = {
        id: 'session-1',
        userId: 'user-1',
        connectorId: 'conn-1',
        stationId: 'station-1',
        targetMode: 'TARGET_KWH',
        targetValue: 20,
        currentKwh: 20.5, // exceeded target
        startTime: new Date(),
      };
      mockPrisma.chargingSession.findMany.mockResolvedValue([session]);
      mockPrisma.chargingSession.update.mockResolvedValue({});
      mockPrisma.connector.update.mockResolvedValue({});

      await simulator.checkAutoStop();

      expect(mockPrisma.chargingSession.update).toHaveBeenCalledWith({
        where: { id: 'session-1' },
        data: expect.objectContaining({
          status: 'COMPLETED',
          meterEnd: 20.5,
          currentPower: 0,
        }),
      });
      expect(mockPrisma.connector.update).toHaveBeenCalledWith({
        where: { id: 'conn-1' },
        data: { status: 'AVAILABLE' },
      });
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'charging.session.completed',
        expect.objectContaining({ sessionId: 'session-1', autoStopped: true }),
      );
    });

    it('should auto-stop session when TARGET_MINUTES reached', async () => {
      const session = {
        id: 'session-2',
        userId: 'user-1',
        connectorId: 'conn-1',
        stationId: 'station-1',
        targetMode: 'TARGET_MINUTES',
        targetValue: 30, // 30 minutes
        currentKwh: 10,
        startTime: new Date(Date.now() - 31 * 60 * 1000), // 31 min ago
      };
      mockPrisma.chargingSession.findMany.mockResolvedValue([session]);
      mockPrisma.chargingSession.update.mockResolvedValue({});
      mockPrisma.connector.update.mockResolvedValue({});

      await simulator.checkAutoStop();

      expect(mockPrisma.chargingSession.update).toHaveBeenCalledWith({
        where: { id: 'session-2' },
        data: expect.objectContaining({ status: 'COMPLETED' }),
      });
    });

    it('should auto-stop FULL mode session when max kWh reached', async () => {
      const session = {
        id: 'session-3',
        userId: 'user-1',
        connectorId: 'conn-1',
        stationId: 'station-1',
        targetMode: 'FULL',
        targetValue: null,
        currentKwh: 80.5, // exceeded 80 kWh max
        startTime: new Date(),
      };
      mockPrisma.chargingSession.findMany.mockResolvedValue([session]);
      mockPrisma.chargingSession.update.mockResolvedValue({});
      mockPrisma.connector.update.mockResolvedValue({});

      await simulator.checkAutoStop();

      expect(mockPrisma.chargingSession.update).toHaveBeenCalledWith({
        where: { id: 'session-3' },
        data: expect.objectContaining({ status: 'COMPLETED' }),
      });
    });

    it('should NOT auto-stop if target not reached', async () => {
      const session = {
        id: 'session-4',
        userId: 'user-1',
        connectorId: 'conn-1',
        stationId: 'station-1',
        targetMode: 'TARGET_KWH',
        targetValue: 50,
        currentKwh: 25, // not yet reached
        startTime: new Date(),
      };
      mockPrisma.chargingSession.findMany.mockResolvedValue([session]);

      await simulator.checkAutoStop();

      expect(mockPrisma.chargingSession.update).not.toHaveBeenCalled();
    });
  });

  describe('accumulateIdleFees', () => {
    it('should accumulate idle fee after grace period', async () => {
      // 10 minutes idle (5 min grace + 5 min billable)
      const idleStartTime = new Date(Date.now() - 10 * 60 * 1000);
      const session = {
        id: 'session-idle',
        idleStartTime,
        idleFeePerMinute: 5.0,
        totalIdleFee: 0,
      };
      mockPrisma.chargingSession.findMany.mockResolvedValue([session]);
      mockPrisma.chargingSession.update.mockResolvedValue({});

      await simulator.accumulateIdleFees();

      // Billable: ~5 minutes × 5 ฿/min = ~25 ฿
      expect(mockPrisma.chargingSession.update).toHaveBeenCalledWith({
        where: { id: 'session-idle' },
        data: {
          totalIdleFee: expect.any(Number),
        },
      });

      const updateCall = mockPrisma.chargingSession.update.mock.calls[0][0];
      const fee = updateCall.data.totalIdleFee;
      // Should be approximately 25 (5 billable min * 5 ฿/min)
      expect(fee).toBeGreaterThan(20);
      expect(fee).toBeLessThan(30);
    });

    it('should NOT accumulate fee within grace period', async () => {
      // Only 3 minutes idle (within 5 min grace)
      const idleStartTime = new Date(Date.now() - 3 * 60 * 1000);
      const session = {
        id: 'session-grace',
        idleStartTime,
        idleFeePerMinute: 5.0,
        totalIdleFee: 0,
      };
      mockPrisma.chargingSession.findMany.mockResolvedValue([session]);

      await simulator.accumulateIdleFees();

      expect(mockPrisma.chargingSession.update).not.toHaveBeenCalled();
    });

    it('should skip sessions without idleStartTime', async () => {
      const session = {
        id: 'session-no-idle',
        idleStartTime: null,
        idleFeePerMinute: 5.0,
        totalIdleFee: 0,
      };
      mockPrisma.chargingSession.findMany.mockResolvedValue([session]);

      await simulator.accumulateIdleFees();

      expect(mockPrisma.chargingSession.update).not.toHaveBeenCalled();
    });
  });

  describe('handleSessionStarted', () => {
    it('should mark connector as OCCUPIED', async () => {
      mockPrisma.connector.update.mockResolvedValue({});

      await simulator.handleSessionStarted({
        id: 'evt-1',
        name: 'charging.session.started',
        occurredAt: new Date().toISOString(),
        payload: { connectorId: 'conn-1', sessionId: 's1', userId: 'u1' },
      });

      expect(mockPrisma.connector.update).toHaveBeenCalledWith({
        where: { id: 'conn-1' },
        data: { status: 'OCCUPIED' },
      });
    });
  });

  describe('handleSessionCompleted', () => {
    it('should transition session to IDLE and publish idle event', async () => {
      mockPrisma.chargingSession.findUnique.mockResolvedValue({
        id: 'session-1',
        status: 'COMPLETED',
      });
      mockPrisma.chargingSession.update.mockResolvedValue({});
      mockPrisma.connector.update.mockResolvedValue({});

      await simulator.handleSessionCompleted({
        id: 'evt-2',
        name: 'charging.session.completed',
        occurredAt: new Date().toISOString(),
        payload: { sessionId: 'session-1', connectorId: 'conn-1' },
      });

      expect(mockPrisma.chargingSession.update).toHaveBeenCalledWith({
        where: { id: 'session-1' },
        data: expect.objectContaining({
          status: 'IDLE',
          idleStartTime: expect.any(Date),
        }),
      });
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'charging.session.idle.started',
        expect.objectContaining({ sessionId: 'session-1' }),
      );
    });
  });
});
