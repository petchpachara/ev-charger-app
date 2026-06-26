import { Injectable } from '@nestjs/common';
import { PrismaService } from '../foundation/prisma';
import { DomainEventBus } from '../foundation/events';
import {
  ConflictError,
  NotFoundError,
  ForbiddenError,
} from '../foundation/http';
import { StartSessionDtoType } from './dto';

@Injectable()
export class ChargingSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: DomainEventBus,
  ) {}

  async startSession(dto: StartSessionDtoType, userId: string) {
    const { connectorId, bookingId, targetMode, targetValue } = dto;

    // Validate connector exists
    const connector = await this.prisma.connector.findUnique({
      where: { id: connectorId },
    });
    if (!connector) {
      throw new NotFoundError('Connector not found', 'CONNECTOR_NOT_FOUND');
    }

    // Validate connector is AVAILABLE or user has matching booking
    if (connector.status !== 'AVAILABLE') {
      if (bookingId) {
        const booking = await this.prisma.booking.findFirst({
          where: {
            id: bookingId,
            userId,
            connectorId,
            status: { in: ['CONFIRMED', 'ACTIVE'] },
          },
        });
        if (!booking) {
          throw new ConflictError(
            'Connector is not available and no valid booking found',
            'CONNECTOR_NOT_AVAILABLE',
          );
        }
      } else {
        throw new ConflictError(
          'Connector is not available',
          'CONNECTOR_NOT_AVAILABLE',
        );
      }
    }

    // Create session with status STARTING
    const session = await this.prisma.chargingSession.create({
      data: {
        userId,
        connectorId,
        stationId: connector.stationId,
        bookingId: bookingId ?? null,
        status: 'STARTING',
        targetMode: targetMode ?? null,
        targetValue: targetValue ?? null,
        currentKwh: 0,
        currentPower: 0,
        totalIdleFee: 0,
        idleFeePerMinute: 5.0,
      },
    });

    // MVP: Simulate OCPP RemoteStart — immediately transition to CHARGING
    const updatedSession = await this.prisma.chargingSession.update({
      where: { id: session.id },
      data: {
        status: 'CHARGING',
        startTime: new Date(),
        meterStart: 0,
        currentPower: connector.powerKw,
      },
    });

    // Mark connector as OCCUPIED
    await this.prisma.connector.update({
      where: { id: connectorId },
      data: { status: 'OCCUPIED' },
    });

    // Publish domain event
    const event = this.eventBus.createEvent('charging.session.started', {
      sessionId: updatedSession.id,
      userId,
      connectorId,
      stationId: connector.stationId,
    });
    this.eventBus.publish(event);

    return updatedSession;
  }

  async stopSession(sessionId: string, userId: string) {
    const session = await this.prisma.chargingSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      throw new NotFoundError('Session not found', 'SESSION_NOT_FOUND');
    }

    if (session.userId !== userId) {
      throw new ForbiddenError(
        'Cannot stop another user\'s session',
        'SESSION_FORBIDDEN',
      );
    }

    if (session.status !== 'CHARGING') {
      throw new ConflictError(
        'Only CHARGING sessions can be stopped',
        'SESSION_NOT_STOPPABLE',
      );
    }

    // MVP: Simulate OCPP RemoteStop — immediately transition to COMPLETED
    const updatedSession = await this.prisma.chargingSession.update({
      where: { id: sessionId },
      data: {
        status: 'COMPLETED',
        endTime: new Date(),
        meterEnd: session.currentKwh,
        currentPower: 0,
      },
    });

    // Mark connector as AVAILABLE
    await this.prisma.connector.update({
      where: { id: session.connectorId },
      data: { status: 'AVAILABLE' },
    });

    // Publish domain event
    const event = this.eventBus.createEvent('charging.session.completed', {
      sessionId: updatedSession.id,
      userId,
      connectorId: session.connectorId,
      stationId: session.stationId,
      totalKwh: updatedSession.meterEnd,
    });
    this.eventBus.publish(event);

    return updatedSession;
  }

  async getActiveSessions(userId: string) {
    return this.prisma.chargingSession.findMany({
      where: {
        userId,
        status: { in: ['STARTING', 'CHARGING'] },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getSessionHistory(userId: string, page: number, limit: number) {
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.chargingSession.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.chargingSession.count({ where: { userId } }),
    ]);

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
