import { Injectable } from '@nestjs/common';
import { PrismaService } from '../foundation/prisma';
import { DomainEventBus } from '../foundation/events';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
  ForbiddenError,
} from '../foundation/http';
import { CreateBookingDtoType } from './dto';

@Injectable()
export class BookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: DomainEventBus,
  ) {}

  async create(dto: CreateBookingDtoType, userId: string) {
    const { connectorId, startSlot, slotCount } = dto;

    // Validate startSlot is aligned to 30min boundary
    const startTime = new Date(startSlot);
    if (startTime.getMinutes() % 30 !== 0 || startTime.getSeconds() !== 0) {
      throw new ValidationError('startSlot must be aligned to 30-minute boundary');
    }

    const now = new Date();

    // startSlot must be in the future
    if (startTime <= now) {
      throw new ValidationError('startSlot must be in the future');
    }

    // Booking allowed for TODAY only — endTime must not pass into tomorrow
    const endTime = new Date(startTime.getTime() + slotCount * 30 * 60 * 1000);
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);
    if (startTime > endOfToday || endTime > new Date(endOfToday.getTime() + 1000)) {
      throw new ValidationError('Bookings are allowed for today only');
    }

    // Validate connector exists
    const connector = await this.prisma.connector.findUnique({
      where: { id: connectorId },
    });
    if (!connector) {
      throw new NotFoundError('Connector not found', 'CONNECTOR_NOT_FOUND');
    }

    const stationId = connector.stationId;

    // Calculate gracePeriodEnd (endTime already computed above)
    const gracePeriodEnd = new Date(startTime.getTime() + 15 * 60 * 1000);

    // Anti-hoarding: max 2 CONFIRMED bookings per user
    const confirmedCount = await this.prisma.booking.count({
      where: { userId, status: 'CONFIRMED' },
    });
    if (confirmedCount >= 2) {
      throw new ConflictError(
        'Maximum 2 active bookings allowed',
        'BOOKING_ANTI_HOARDING',
      );
    }

    // Overlap check with transaction + row lock
    const booking = await this.prisma.withTransaction(async (tx) => {
      const overlap = await tx.$queryRaw`
        SELECT 1 FROM booking."Booking"
        WHERE "connectorId" = ${connectorId}::uuid
          AND status = 'CONFIRMED'
          AND "startTime" < ${endTime}
          AND "endTime" > ${startTime}
        FOR UPDATE LIMIT 1
      ` as any[];

      if (overlap.length > 0) {
        throw new ConflictError('Time slot already booked', 'BOOKING_OVERLAP');
      }

      return tx.booking.create({
        data: {
          userId,
          connectorId,
          stationId,
          startTime,
          endTime,
          status: 'CONFIRMED',
          gracePeriodEnd,
        },
      });
    });

    // Publish domain event
    const event = this.eventBus.createEvent('booking.booking.created', {
      bookingId: booking.id,
      userId,
      connectorId,
      stationId,
      startTime: booking.startTime.toISOString(),
      endTime: booking.endTime.toISOString(),
    });
    this.eventBus.publish(event);

    return booking;
  }

  async listUserBookings(userId: string, page: number, limit: number) {
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.booking.findMany({
        where: { userId },
        orderBy: { startTime: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.booking.count({ where: { userId } }),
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

  /**
   * Return busy time ranges for a connector for the rest of today.
   * Includes CONFIRMED bookings and any active charging session.
   */
  async getConnectorBusySlots(connectorId: string) {
    const now = new Date();
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    // CONFIRMED bookings overlapping the remaining of today
    const bookings = await this.prisma.booking.findMany({
      where: {
        connectorId,
        status: 'CONFIRMED',
        endTime: { gt: now },
        startTime: { lte: endOfToday },
      },
      select: { startTime: true, endTime: true },
    });

    const busy: { startTime: string; endTime: string }[] = bookings.map((b) => ({
      startTime: b.startTime.toISOString(),
      endTime: b.endTime.toISOString(),
    }));

    // Active charging session — block until end of current slot (best-effort)
    const activeSession = await this.prisma.chargingSession.findFirst({
      where: { connectorId, status: { in: ['STARTING', 'CHARGING'] } },
      select: { startTime: true },
    });
    if (activeSession?.startTime) {
      // Block the current in-progress 30-min slot
      const slotStart = new Date(activeSession.startTime);
      slotStart.setSeconds(0, 0);
      slotStart.setMinutes(slotStart.getMinutes() < 30 ? 0 : 30);
      const slotEnd = new Date(slotStart.getTime() + 30 * 60 * 1000);
      busy.push({
        startTime: slotStart.toISOString(),
        endTime: slotEnd.toISOString(),
      });
    }

    return { busy };
  }

  async cancel(id: string, userId: string) {
    const booking = await this.prisma.booking.findUnique({ where: { id } });

    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    if (booking.userId !== userId) {
      throw new ForbiddenError(
        'Cannot cancel another user\'s booking',
        'BOOKING_FORBIDDEN',
      );
    }

    if (booking.status !== 'CONFIRMED') {
      throw new ConflictError(
        'Only confirmed bookings can be cancelled',
        'BOOKING_NOT_CANCELLABLE',
      );
    }

    const updated = await this.prisma.booking.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });

    // Publish domain event
    const event = this.eventBus.createEvent('booking.booking.cancelled', {
      bookingId: id,
      userId,
      connectorId: booking.connectorId,
      stationId: booking.stationId,
    });
    this.eventBus.publish(event);

    return updated;
  }
}
