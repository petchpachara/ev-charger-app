import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ZoneService } from './zone.service';
import { CreateZoneDto, AssignStationToZoneDto } from './dto';
import { CreateZoneDtoType, AssignStationToZoneDtoType } from './dto';
import { ZodValidationPipe } from '../foundation/http/zod-validation.pipe';
import { JwtAuthGuard } from '../foundation/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../foundation/auth/guards/roles.guard';
import { Roles } from '../foundation/auth/decorators/roles.decorator';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('STATION_OPERATOR')
export class ZoneController {
  constructor(private readonly zoneService: ZoneService) {}

  @Get('zones')
  async listZones() {
    return this.zoneService.findAll();
  }

  @Post('zones')
  @HttpCode(HttpStatus.CREATED)
  async createZone(
    @Body(new ZodValidationPipe(CreateZoneDto)) dto: CreateZoneDtoType,
  ) {
    return this.zoneService.create(dto);
  }

  @Post('stations/:stationId/zones')
  @HttpCode(HttpStatus.CREATED)
  async assignStationToZone(
    @Param('stationId') stationId: string,
    @Body(new ZodValidationPipe(AssignStationToZoneDto))
    dto: AssignStationToZoneDtoType,
  ) {
    return this.zoneService.assignStation(stationId, dto);
  }
}
