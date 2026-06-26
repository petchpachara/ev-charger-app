import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard, RolesGuard, Roles, CurrentUser } from '../foundation/auth';
import { ZodValidationPipe } from '../foundation/http';
import { BookingService } from './booking.service';
import {
  CreateBookingDto,
  CreateBookingDtoType,
  ListBookingsQueryDto,
  ListBookingsQueryDtoType,
} from './dto';

@Controller('bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('EV_OWNER')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body(new ZodValidationPipe(CreateBookingDto)) dto: CreateBookingDtoType,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.bookingService.create(dto, user.userId);
  }

  @Get('me')
  async listMine(
    @Query(new ZodValidationPipe(ListBookingsQueryDto)) query: ListBookingsQueryDtoType,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.bookingService.listUserBookings(user.userId, query.page, query.limit);
  }

  @Get('connector/:connectorId/busy')
  async busySlots(@Param('connectorId') connectorId: string) {
    return this.bookingService.getConnectorBusySlots(connectorId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.bookingService.cancel(id, user.userId);
  }
}
