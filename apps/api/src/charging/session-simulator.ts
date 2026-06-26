import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../foundation/prisma';
import { DomainEventBus, OnDomainEvent, DomainEvent } from '../foundation/events';
import { RealtimeGateway } from '../foundation/realtime/realtime.gateway';

/** Grace period in minutes before idle fee starts accumulating */
const IDLE_GRACE_PERIOD_MINUTES = 5;

/** Maximum kWh for FULL mode simulation (battery full) */
const FULL_MODE_MAX_KWH = 80;

@Injectable()
export class SessionSimulator {
  private readonly logger = new Logger(SessionSimulator.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: DomainEventBus,
    private readonly realtime: RealtimeGateway,
  ) {}

  /**
   * Every 5 seconds: simulate meter values for all CHARGING sessions,
   * check auto-stop targets, and accumulate idle fees.
   */
  @Cron('*/5 * * * * *')
  async handleMeterValuesCron() {
    await this.simulateMeterValues();
    await this.checkAutoStop();
    await this.accumulateIdleFees();
  }

  /**
   * Simulate meter value increments for all CHARGING sessions.
   * Increment currentKwh by (powerKw * 5/3600) every 5 seconds.
   */
  async simulateMeterValues() {
    const chargingSessions = await this.prisma.chargingSession.findMany({
      where: { status: 'CHARGING' },
    });

    for (const session of chargingSessions) {
      const incrementKwh = (session.currentPower * 5) / 3600;
      const newKwh = session.currentKwh + incrementKwh;

      await this.prisma.chargingSession.update({
        where: { id: session.id },
        data: { currentKwh: newKwh },
      });

      // Calculate elapsed minutes
      const elapsedMs = session.startTime
        ? Date.now() - new Date(session.startTime).getTime()
        : 0;
      const elapsedMinutes = elapsedMs / 60000;

      // Estimate cost (simplified: 7 THB/kWh average)
      const estimatedCost = newKwh * 7;

      // Push real-time update to Socket.IO room
      this.realtime.emitToRoom(`session:${session.id}`, 'session:progress', {
        sessionId: session.id,
        currentKwh: Math.round(newKwh * 1000) / 1000,
        currentPower: session.currentPower,
        elapsedMinutes: Math.round(elapsedMinutes * 10) / 10,
        estimatedCost: Math.round(estimatedCost * 100) / 100,
      });
    }
  }

  /**
   * Check if any CHARGING session has reached its target and auto-stop.
   */
  async checkAutoStop() {
    const chargingSessions = await this.prisma.chargingSession.findMany({
      where: { status: 'CHARGING' },
    });

    for (const session of chargingSessions) {
      let shouldStop = false;

      if (session.targetMode === 'TARGET_KWH' && session.targetValue) {
        if (session.currentKwh >= session.targetValue) {
          shouldStop = true;
        }
      } else if (session.targetMode === 'TARGET_MINUTES' && session.targetValue) {
        const elapsedMs = session.startTime
          ? Date.now() - new Date(session.startTime).getTime()
          : 0;
        const elapsedMinutes = elapsedMs / 60000;
        if (elapsedMinutes >= session.targetValue) {
          shouldStop = true;
        }
      } else if (session.targetMode === 'FULL' || !session.targetMode) {
        // FULL mode: stop at simulated max capacity
        if (session.currentKwh >= FULL_MODE_MAX_KWH) {
          shouldStop = true;
        }
      }

      if (shouldStop) {
        await this.autoStopSession(session.id, session.userId, session.connectorId, session.stationId, session.currentKwh);
      }
    }
  }

  /**
   * Auto-stop a session that reached its target.
   */
  private async autoStopSession(
    sessionId: string,
    userId: string,
    connectorId: string,
    stationId: string,
    currentKwh: number,
  ) {
    await this.prisma.chargingSession.update({
      where: { id: sessionId },
      data: {
        status: 'COMPLETED',
        endTime: new Date(),
        meterEnd: currentKwh,
        currentPower: 0,
      },
    });

    await this.prisma.connector.update({
      where: { id: connectorId },
      data: { status: 'AVAILABLE' },
    });

    const event = this.eventBus.createEvent('charging.session.completed', {
      sessionId,
      userId,
      connectorId,
      stationId,
      totalKwh: currentKwh,
      autoStopped: true,
    });
    this.eventBus.publish(event);

    this.logger.log(`Auto-stopped session ${sessionId} (target reached)`);
  }

  /**
   * Accumulate idle fees for COMPLETED sessions where connector is still OCCUPIED.
   * After a 5-minute grace period, charge 5฿/min.
   */
  async accumulateIdleFees() {
    const idleSessions = await this.prisma.chargingSession.findMany({
      where: { status: 'IDLE' },
    });

    for (const session of idleSessions) {
      if (!session.idleStartTime) continue;

      const idleMs = Date.now() - new Date(session.idleStartTime).getTime();
      const idleMinutes = idleMs / 60000;

      // Only accumulate after grace period
      if (idleMinutes > IDLE_GRACE_PERIOD_MINUTES) {
        const billableMinutes = idleMinutes - IDLE_GRACE_PERIOD_MINUTES;
        const totalIdleFee = billableMinutes * session.idleFeePerMinute;

        await this.prisma.chargingSession.update({
          where: { id: session.id },
          data: {
            totalIdleFee: Math.round(totalIdleFee * 100) / 100,
          },
        });
      }
    }
  }

  /**
   * Subscribe to charging.session.started — update connector status to OCCUPIED.
   */
  @OnDomainEvent('charging.session.started')
  async handleSessionStarted(event: DomainEvent) {
    const { connectorId } = event.payload;
    await this.prisma.connector.update({
      where: { id: connectorId },
      data: { status: 'OCCUPIED' },
    });
    this.logger.log(`Connector ${connectorId} marked OCCUPIED (session started)`);
  }

  /**
   * Subscribe to charging.session.completed — for MVP, just mark connector AVAILABLE.
   * In production with real OCPP, we'd check if cable is still connected before starting idle tracking.
   */
  @OnDomainEvent('charging.session.completed')
  async handleSessionCompleted(event: DomainEvent) {
    const { connectorId } = event.payload;

    // MVP: immediately release connector when session completes
    await this.prisma.connector.update({
      where: { id: connectorId },
      data: { status: 'AVAILABLE' },
    });

    this.logger.log(`Connector ${connectorId} released (session completed)`);
  }
}
