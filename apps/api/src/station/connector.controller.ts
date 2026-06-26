import {
  Controller,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ConnectorService } from './connector.service';
import { CreateConnectorDto, UpdateConnectorDto } from './dto';
import { CreateConnectorDtoType, UpdateConnectorDtoType } from './dto';
import { ZodValidationPipe } from '../foundation/http/zod-validation.pipe';
import { JwtAuthGuard } from '../foundation/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../foundation/auth/guards/roles.guard';
import { Roles } from '../foundation/auth/decorators/roles.decorator';

@Controller('stations/:stationId/connectors')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('STATION_OPERATOR')
export class ConnectorController {
  constructor(private readonly connectorService: ConnectorService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Param('stationId') stationId: string,
    @Body(new ZodValidationPipe(CreateConnectorDto)) dto: CreateConnectorDtoType,
  ) {
    return this.connectorService.create(stationId, dto);
  }

  @Patch(':id')
  async update(
    @Param('stationId') stationId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateConnectorDto)) dto: UpdateConnectorDtoType,
  ) {
    return this.connectorService.update(stationId, id, dto);
  }

  @Delete(':id')
  async delete(
    @Param('stationId') stationId: string,
    @Param('id') id: string,
  ) {
    return this.connectorService.delete(stationId, id);
  }
}
