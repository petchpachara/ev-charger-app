import { Injectable } from '@nestjs/common';
import { PrismaService } from '../foundation/prisma';
import { DomainEventBus, OnDomainEvent, DomainEvent } from '../foundation/events';
import { NotFoundError, ForbiddenError, ConflictError } from '../foundation/http';
import { JoinWaitlistDtoType } from './dto';

@Injectable()
export class WaitlistService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: DomainEventBus,
  ) {}

  async join(dto: JoinWaitlistDtoType, userId: string) {
    const { stationId, connectorType } = dto;

    // Verify station exists
    const station = await this.prisma.station.findUnique({
      where: { id: stationId },
    });
    if (!station) {
      throw new NotFoundError('Station not found', 'STATION_NOT_FOUND');
    }

    // Calculate position: max position for that station + 1
    const maxEntry = await this.prisma.waitlistEntry.findFirst({
      where: { stationId },
      orderBy: { position: 'desc' },
      select: { position: true },
    });
    const position = (maxEntry?.position ?? 0) + 1;

    const entry = await this.prisma.waitlistEntry.create({
      data: {
        userId,
        stationId,
        connectorType: connectorType ?? null,
        position,
        status: 'WAITING',
      },
    });

    return entry;
  }

  async listUserEntries(userId: string) {
    return this.prisma.waitlistEntry.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async leave(id: string, userId: string) {
    const entry = await this.prisma.waitlistEntry.findUnique({
      where: { id },
    });

    if (!entry) {
      throw new NotFoundError('Waitlist entry not found', 'WAITLIST_NOT_FOUND');
    }

    if (entry.userId !== userId) {
      throw new ForbiddenError(
        'Cannot remove another user\'s waitlist entry',
        'WAITLIST_FORBIDDEN',
      );
    }

    if (entry.status !== 'WAITING') {
      throw new ConflictError(
        'Only entries in WAITING status can be removed',
        'WAITLIST_NOT_REMOVABLE',
      );
    }

    await this.prisma.waitlistEntry.delete({ where: { id } });

    return { deleted: true };
  }

  @OnDomainEvent('station.connector.updated')
  async handleConnectorUpdated(event: DomainEvent) {
    const { stationId, status } = event.payload;

    if (status !== 'AVAILABLE') {
      return;
    }

    // Find first WAITING entry for this station
    const firstWaiting = await this.prisma.waitlistEntry.findFirst({
      where: { stationId, status: 'WAITING' },
      orderBy: { position: 'asc' },
    });

    if (!firstWaiting) {
      return;
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);

    // Mark as NOTIFIED
    await this.prisma.waitlistEntry.update({
      where: { id: firstWaiting.id },
      data: {
        status: 'NOTIFIED',
        notifiedAt: now,
        expiresAt,
      },
    });

    // Publish notify event
    const notifyEvent = this.eventBus.createEvent('booking.waitlist.notify', {
      waitlistEntryId: firstWaiting.id,
      userId: firstWaiting.userId,
      stationId,
      expiresAt: expiresAt.toISOString(),
    });
    this.eventBus.publish(notifyEvent);
  }

  /**
   * Notify the next person in the queue for a given station.
   * Called by scheduler when a NOTIFIED entry expires.
   */
  async notifyNext(stationId: string) {
    const nextWaiting = await this.prisma.waitlistEntry.findFirst({
      where: { stationId, status: 'WAITING' },
      orderBy: { position: 'asc' },
    });

    if (!nextWaiting) {
      return;
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);

    await this.prisma.waitlistEntry.update({
      where: { id: nextWaiting.id },
      data: {
        status: 'NOTIFIED',
        notifiedAt: now,
        expiresAt,
      },
    });

    const notifyEvent = this.eventBus.createEvent('booking.waitlist.notify', {
      waitlistEntryId: nextWaiting.id,
      userId: nextWaiting.userId,
      stationId,
      expiresAt: expiresAt.toISOString(),
    });
    this.eventBus.publish(notifyEvent);
  }
}
