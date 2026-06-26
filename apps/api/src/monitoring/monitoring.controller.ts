import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { MonitoringService } from './monitoring.service';
import { AlertService } from './alert.service';
import { JwtAuthGuard } from '../foundation/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../foundation/auth/guards/roles.guard';
import { Roles } from '../foundation/auth/decorators/roles.decorator';
import { CurrentUser } from '../foundation/auth/decorators/current-user.decorator';

@Controller('monitoring')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('STATION_OPERATOR')
export class MonitoringController {
  constructor(
    private readonly monitoringService: MonitoringService,
    private readonly alertService: AlertService,
  ) {}

  @Get('dashboard')
  async getDashboard(
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.monitoringService.getDashboard(user.userId);
  }

  @Get('stats')
  async getStats(
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.monitoringService.getStats(user.userId);
  }

  @Get('alerts')
  async getAlerts(
    @CurrentUser() user: { userId: string; roles: string[] },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const params = {
      page: page ? Math.max(parseInt(page, 10) || 1, 1) : 1,
      limit: limit ? Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100) : 20,
    };
    return this.alertService.findAlerts(user.userId, params);
  }

  @Post('alerts/:id/acknowledge')
  @HttpCode(HttpStatus.OK)
  async acknowledgeAlert(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    await this.alertService.acknowledge(id, user.userId);
    return { acknowledged: true };
  }
}
