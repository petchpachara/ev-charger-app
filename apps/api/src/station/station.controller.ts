import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { StationService } from './station.service';
import { CreateStationDto, UpdateStationDto } from './dto';
import { CreateStationDtoType, UpdateStationDtoType } from './dto';
import { ZodValidationPipe } from '../foundation/http/zod-validation.pipe';
import { JwtAuthGuard } from '../foundation/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../foundation/auth/guards/roles.guard';
import { Roles } from '../foundation/auth/decorators/roles.decorator';
import { CurrentUser } from '../foundation/auth/decorators/current-user.decorator';

@Controller('stations')
export class StationController {
  constructor(private readonly stationService: StationService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STATION_OPERATOR')
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body(new ZodValidationPipe(CreateStationDto)) dto: CreateStationDtoType,
    @CurrentUser() user: { userId: string; roles: string[] },
  ) {
    return this.stationService.create(dto, user.userId);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  async findAll(
    @CurrentUser() user: { userId: string; roles: string[] },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('isActive') isActive?: string,
  ) {
    const params = {
      page: page ? parseInt(page, 10) || 1 : undefined,
      limit: limit ? parseInt(limit, 10) || 20 : undefined,
      isActive:
        isActive !== undefined ? isActive === 'true' : undefined,
      operatorId: user.userId,
    };
    return this.stationService.findAll(params);
  }

  @Get(':stationId')
  @UseGuards(JwtAuthGuard)
  async findOne(@Param('stationId') stationId: string) {
    return this.stationService.findOne(stationId);
  }

  @Patch(':stationId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STATION_OPERATOR')
  async update(
    @Param('stationId') stationId: string,
    @Body(new ZodValidationPipe(UpdateStationDto)) dto: UpdateStationDtoType,
  ) {
    return this.stationService.update(stationId, dto);
  }
}
