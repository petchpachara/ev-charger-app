import { Controller, Get, Query, Param, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../foundation/auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../foundation/http/zod-validation.pipe';
import { DiscoveryService } from './discovery.service';
import { NearbyQuerySchema, NearbyQueryDto } from './dto';

@Controller('discovery')
@UseGuards(JwtAuthGuard)
export class DiscoveryController {
  constructor(private readonly discoveryService: DiscoveryService) {}

  /**
   * GET /api/v1/discovery/nearby
   * Find stations within a radius, sorted by distance.
   */
  @Get('nearby')
  async nearby(
    @Query(new ZodValidationPipe(NearbyQuerySchema)) query: NearbyQueryDto,
  ) {
    return this.discoveryService.nearbyStations(query);
  }

  /**
   * GET /api/v1/discovery/stations/:id
   * Full station detail with connectors and current status.
   */
  @Get('stations/:id')
  async stationDetail(@Param('id') id: string) {
    return this.discoveryService.stationDetail(id);
  }
}
