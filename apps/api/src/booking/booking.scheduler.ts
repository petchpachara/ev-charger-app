import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../foundation/prisma';
import { DomainEventBus } from '../foundation/events';
import { WaitlistService } from './waitlist.service';

@Injectable()
export class BookingScheduler {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: DomainEventBus,
    private readonly waitlistService: WaitlistService,
  ) {}

  @Cron('*/1 * * * *')
  async handleGracePeriodExpiry() {
    const now = new Date();

    // Find CONFIRMED bookings where grace period has expired
    const expiredBookings = await this.prisma.booking.findMany({
      where: {
        status: 'CONFIRMED',
        gracePeriodEnd: { lt: now },
      },
    });

    for (const booking of expiredBookings) {
      await this.prisma.booking.update({
        where: { id: booking.id },
        data: { status: 'CANCELLED_NO_SHOW' },
      });

      const event = this.eventBus.createEvent('booking.booking.expired', {
        bookingId: booking.id,
        userId: booking.userId,
        connectorId: booking.connectorId,
        stationId: booking.stationId,
      });
      this.eventBus.publish(event);
    }

    // Find NOTIFIED waitlist entries where expiresAt < now
    const expiredWaitlist = await this.prisma.waitlistEntry.findMany({
      where: {
        status: 'NOTIFIED',
        expiresAt: { lt: now },
      },
    });

    for (const entry of expiredWaitlist) {
      await this.prisma.waitlistEntry.update({
        where: { id: entry.id },
        data: { status: 'EXPIRED' },
      });

      // Notify next in queue
      await this.waitlistService.notifyNext(entry.stationId);
    }
  }
}
