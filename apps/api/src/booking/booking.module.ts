import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { WaitlistController } from './waitlist.controller';
import { WaitlistService } from './waitlist.service';
import { BookingScheduler } from './booking.scheduler';

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [BookingController, WaitlistController],
  providers: [BookingService, WaitlistService, BookingScheduler],
  exports: [BookingService, WaitlistService],
})
export class BookingModule {}
