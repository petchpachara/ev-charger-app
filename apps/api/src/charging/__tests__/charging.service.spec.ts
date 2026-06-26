import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ChargingSessionService } from '../charging.service';

// Mock PrismaService
const mockPrisma = {
  connector: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  booking: {
    findFirst: vi.fn(),
  },
  chargingSession: {
    create: vi.fn(),
    update: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
};

// Mock EventBus
const mockEventBus = {
  createEvent: vi.fn().mockReturnValue({ id: 'evt-1', name: 'test', payload: {} }),
  publish: vi.fn(),
};

describe('ChargingSessionService', () => {
  let service: ChargingSessionService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ChargingSessionService(
      mockPrisma as any,
      mockEventBus as any,
    );
  });

  describe('startSession', () => {
    const userId = 'user-1';
    const dto = { connectorId: 'conn-1' };
    const connector = {
      id: 'conn-1',
      stationId: 'station-1',
      status: 'AVAILABLE',
      powerKw: 50,
    };

    it('should start a session successfully', async () => {
      mockPrisma.connector.findUnique.mockResolvedValue(connector);
      mockPrisma.chargingSession.create.mockResolvedValue({
        id: 'session-1',
        userId,
        connectorId: 'conn-1',
        stationId: 'station-1',
        status: 'STARTING',
      });
      mockPrisma.chargingSession.update.mockResolvedValue({
        id: 'session-1',
        userId,
        connectorId: 'conn-1',
        stationId: 'station-1',
        status: 'CHARGING',
        startTime: new Date(),
        meterStart: 0,
        currentPower: 50,
      });
      mockPrisma.connector.update.mockResolvedValue({});

      const result = await service.startSession(dto, userId);

      expect(result.status).toBe('CHARGING');
      expect(result.meterStart).toBe(0);
      expect(mockPrisma.connector.update).toHaveBeenCalledWith({
        where: { id: 'conn-1' },
        data: { status: 'OCCUPIED' },
      });
      expect(mockEventBus.publish).toHaveBeenCalled();
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'charging.session.started',
        expect.objectContaining({ sessionId: 'session-1', userId, connectorId: 'conn-1' }),
      );
    });

    it('should throw NotFoundError if connector does not exist', async () => {
      mockPrisma.connector.findUnique.mockResolvedValue(null);

      await expect(service.startSession(dto, userId)).rejects.toMatchObject({
        statusCode: 404,
        errorCode: 'CONNECTOR_NOT_FOUND',
      });
    });

    it('should throw ConflictError if connector is not AVAILABLE and no booking', async () => {
      mockPrisma.connector.findUnique.mockResolvedValue({
        ...connector,
        status: 'OCCUPIED',
      });

      await expect(service.startSession(dto, userId)).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'CONNECTOR_NOT_AVAILABLE',
      });
    });

    it('should allow start if connector is OCCUPIED but user has valid booking', async () => {
      mockPrisma.connector.findUnique.mockResolvedValue({
        ...connector,
        status: 'RESERVED',
      });
      mockPrisma.booking.findFirst.mockResolvedValue({
        id: 'booking-1',
        userId,
        connectorId: 'conn-1',
        status: 'CONFIRMED',
      });
      mockPrisma.chargingSession.create.mockResolvedValue({
        id: 'session-2',
        userId,
        connectorId: 'conn-1',
        stationId: 'station-1',
        status: 'STARTING',
      });
      mockPrisma.chargingSession.update.mockResolvedValue({
        id: 'session-2',
        status: 'CHARGING',
        startTime: new Date(),
        meterStart: 0,
        currentPower: 50,
      });
      mockPrisma.connector.update.mockResolvedValue({});

      const result = await service.startSession(
        { connectorId: 'conn-1', bookingId: 'booking-1' },
        userId,
      );

      expect(result.status).toBe('CHARGING');
    });

    it('should throw ConflictError if connector is not AVAILABLE and booking not found', async () => {
      mockPrisma.connector.findUnique.mockResolvedValue({
        ...connector,
        status: 'OCCUPIED',
      });
      mockPrisma.booking.findFirst.mockResolvedValue(null);

      await expect(
        service.startSession({ connectorId: 'conn-1', bookingId: 'booking-1' }, userId),
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'CONNECTOR_NOT_AVAILABLE',
      });
    });
  });

  describe('stopSession', () => {
    const userId = 'user-1';

    it('should stop a CHARGING session successfully', async () => {
      mockPrisma.chargingSession.findUnique.mockResolvedValue({
        id: 'session-1',
        userId,
        connectorId: 'conn-1',
        stationId: 'station-1',
        status: 'CHARGING',
        currentKwh: 15.5,
      });
      mockPrisma.chargingSession.update.mockResolvedValue({
        id: 'session-1',
        status: 'COMPLETED',
        endTime: new Date(),
        meterEnd: 15.5,
        currentPower: 0,
      });
      mockPrisma.connector.update.mockResolvedValue({});

      const result = await service.stopSession('session-1', userId);

      expect(result.status).toBe('COMPLETED');
      expect(result.meterEnd).toBe(15.5);
      expect(mockPrisma.connector.update).toHaveBeenCalledWith({
        where: { id: 'conn-1' },
        data: { status: 'AVAILABLE' },
      });
      expect(mockEventBus.createEvent).toHaveBeenCalledWith(
        'charging.session.completed',
        expect.objectContaining({ sessionId: 'session-1', totalKwh: 15.5 }),
      );
    });

    it('should throw NotFoundError if session does not exist', async () => {
      mockPrisma.chargingSession.findUnique.mockResolvedValue(null);

      await expect(service.stopSession('nonexist', userId)).rejects.toMatchObject({
        statusCode: 404,
        errorCode: 'SESSION_NOT_FOUND',
      });
    });

    it('should throw ForbiddenError if user does not own the session', async () => {
      mockPrisma.chargingSession.findUnique.mockResolvedValue({
        id: 'session-1',
        userId: 'other-user',
        status: 'CHARGING',
      });

      await expect(service.stopSession('session-1', userId)).rejects.toMatchObject({
        statusCode: 403,
        errorCode: 'SESSION_FORBIDDEN',
      });
    });

    it('should throw ConflictError if session is not CHARGING', async () => {
      mockPrisma.chargingSession.findUnique.mockResolvedValue({
        id: 'session-1',
        userId,
        status: 'COMPLETED',
      });

      await expect(service.stopSession('session-1', userId)).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'SESSION_NOT_STOPPABLE',
      });
    });
  });

  describe('getActiveSessions', () => {
    it('should return active sessions for user', async () => {
      const sessions = [
        { id: 's1', status: 'CHARGING' },
        { id: 's2', status: 'STARTING' },
      ];
      mockPrisma.chargingSession.findMany.mockResolvedValue(sessions);

      const result = await service.getActiveSessions('user-1');

      expect(result).toEqual(sessions);
      expect(mockPrisma.chargingSession.findMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          status: { in: ['STARTING', 'CHARGING'] },
        },
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('getSessionHistory', () => {
    it('should return paginated session history', async () => {
      const items = [{ id: 's1' }, { id: 's2' }];
      mockPrisma.chargingSession.findMany.mockResolvedValue(items);
      mockPrisma.chargingSession.count.mockResolvedValue(25);

      const result = await service.getSessionHistory('user-1', 2, 10);

      expect(result.items).toEqual(items);
      expect(result.meta).toEqual({
        total: 25,
        page: 2,
        limit: 10,
        totalPages: 3,
      });
      expect(mockPrisma.chargingSession.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        orderBy: { createdAt: 'desc' },
        skip: 10,
        take: 10,
      });
    });
  });
});
