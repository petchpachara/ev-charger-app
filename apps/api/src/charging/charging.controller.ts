import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard, RolesGuard, Roles, CurrentUser } from '../foundation/auth';
import { ZodValidationPipe } from '../foundation/http';
import { ChargingSessionService } from './charging.service';
import {
  StartSessionDto,
  StartSessionDtoType,
  SessionHistoryQueryDto,
  SessionHistoryQueryDtoType,
} from './dto';

@Controller('sessions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('EV_OWNER')
export class ChargingController {
  constructor(private readonly chargingService: ChargingSessionService) {}

  @Post('start')
  @HttpCode(HttpStatus.CREATED)
  async start(
    @Body(new ZodValidationPipe(StartSessionDto)) dto: StartSessionDtoType,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.chargingService.startSession(dto, user.userId);
  }

  @Post(':id/stop')
  @HttpCode(HttpStatus.OK)
  async stop(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.chargingService.stopSession(id, user.userId);
  }

  @Get('active')
  async active(
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.chargingService.getActiveSessions(user.userId);
  }

  @Get('history')
  async history(
    @Query(new ZodValidationPipe(SessionHistoryQueryDto)) query: SessionHistoryQueryDtoType,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.chargingService.getSessionHistory(user.userId, query.page, query.limit);
  }
}
