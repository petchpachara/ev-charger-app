import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../foundation/prisma';
import { RedisService } from '../foundation/redis';
import { NotFoundError } from '../foundation/http';
import {
  NearbyQueryDto,
  StationNearbyResult,
  ConnectorRow,
  ConnectorSummary,
  NearbyStationItem,
} from './dto';

@Injectable()
export class DiscoveryService {
  private readonly logger = new Logger(DiscoveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Find nearby stations using PostGIS ST_DWithin + distance sort.
   * Results are cached in Redis for 30 seconds.
   */
  async nearbyStations(query: NearbyQueryDto): Promise<{ stations: NearbyStationItem[] }> {
    const cacheKey = `discovery:nearby:${this.buildCacheHash(query)}`;

    // Check Redis cache
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      this.logger.debug(`Cache hit: ${cacheKey}`);
      return JSON.parse(cached);
    }

    const { lat, lng, radius, limit } = query;

    // PostGIS: find stations within radius, sorted by distance
    const stations = await this.prisma.$queryRaw<StationNearbyResult[]>`
      SELECT s.id, s.name, s.latitude, s.longitude, s.address,
             s."operatingHoursStart", s."operatingHoursEnd", s.facilities, s."isActive",
             ST_Distance(s.location::geography, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography) as "distanceMeters"
      FROM station."Station" s
      WHERE s."isActive" = true
        AND ST_DWithin(s.location::geography, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography, ${radius}::float8)
      ORDER BY "distanceMeters" ASC
      LIMIT ${limit}
    `;

    if (stations.length === 0) {
      const result = { stations: [] };
      await this.redis.set(cacheKey, JSON.stringify(result), 30);
      return result;
    }

    // Fetch connectors for found stations
    const stationIds = stations.map((s) => s.id);
    const connectors = await this.prisma.$queryRaw<ConnectorRow[]>`
      SELECT c.id, c."stationId", c."connectorType", c."powerKw", c."pricingTier", c.status
      FROM station."Connector" c
      WHERE c."stationId" = ANY(${stationIds}::uuid[])
    `;

    // Group connectors by station
    const connectorsByStation = new Map<string, ConnectorRow[]>();
    for (const conn of connectors) {
      const list = connectorsByStation.get(conn.stationId) || [];
      list.push(conn);
      connectorsByStation.set(conn.stationId, list);
    }

    // Build response with connector summaries and apply filters
    const result: NearbyStationItem[] = [];

    for (const station of stations) {
      const stationConnectors = connectorsByStation.get(station.id) || [];

      // Apply connector-level filters
      let filteredConnectors = stationConnectors;

      if (query.connectorType) {
        filteredConnectors = filteredConnectors.filter(
          (c) => c.connectorType === query.connectorType,
        );
      }

      if (query.minPowerKw !== undefined) {
        filteredConnectors = filteredConnectors.filter(
          (c) => c.powerKw >= query.minPowerKw!,
        );
      }

      if (query.pricingTier) {
        filteredConnectors = filteredConnectors.filter(
          (c) => c.pricingTier === query.pricingTier,
        );
      }

      // Skip station if no connectors match filters
      if (filteredConnectors.length === 0 && (query.connectorType || query.minPowerKw !== undefined || query.pricingTier)) {
        continue;
      }

      const summary = this.buildConnectorSummary(
        filteredConnectors.length > 0 ? filteredConnectors : stationConnectors,
      );

      // Apply availableOnly filter
      if (query.availableOnly && summary.available === 0) {
        continue;
      }

      result.push({
        id: station.id,
        name: station.name,
        latitude: station.latitude,
        longitude: station.longitude,
        address: station.address,
        distanceMeters: Math.round(station.distanceMeters),
        isActive: station.isActive,
        operatingHoursStart: station.operatingHoursStart,
        operatingHoursEnd: station.operatingHoursEnd,
        facilities: station.facilities,
        connectorSummary: summary,
      });
    }

    const response = { stations: result };
    await this.redis.set(cacheKey, JSON.stringify(response), 30);

    return response;
  }

  /**
   * Get full station detail with all connectors and their current status.
   * No caching — always returns fresh data.
   */
  async stationDetail(id: string) {
    const station = await this.prisma.station.findUnique({
      where: { id },
      include: {
        connectors: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!station) {
      throw new NotFoundError('Station not found', 'STATION_NOT_FOUND');
    }

    return {
      id: station.id,
      name: station.name,
      latitude: station.latitude,
      longitude: station.longitude,
      address: station.address,
      operatingHoursStart: station.operatingHoursStart,
      operatingHoursEnd: station.operatingHoursEnd,
      facilities: station.facilities,
      isActive: station.isActive,
      createdAt: station.createdAt,
      updatedAt: station.updatedAt,
      connectors: station.connectors.map((c) => ({
        id: c.id,
        connectorType: c.connectorType,
        powerKw: c.powerKw,
        pricingTier: c.pricingTier,
        status: c.status,
      })),
      connectorSummary: this.buildConnectorSummary(
        station.connectors.map((c) => ({
          id: c.id,
          stationId: c.stationId,
          connectorType: c.connectorType,
          powerKw: c.powerKw,
          pricingTier: c.pricingTier,
          status: c.status,
        })),
      ),
    };
  }

  /**
   * Build connector summary from a list of connectors
   */
  private buildConnectorSummary(connectors: ConnectorRow[]): ConnectorSummary {
    const types = [...new Set(connectors.map((c) => c.connectorType))];
    const pricingTiers = [...new Set(connectors.map((c) => c.pricingTier))];
    const available = connectors.filter((c) => c.status === 'AVAILABLE').length;
    const maxPowerKw =
      connectors.length > 0 ? Math.max(...connectors.map((c) => c.powerKw)) : 0;

    return {
      total: connectors.length,
      available,
      types,
      maxPowerKw,
      pricingTiers,
    };
  }

  /**
   * Build a short hash for the cache key from query params
   */
  private buildCacheHash(query: NearbyQueryDto): string {
    const raw = JSON.stringify(query);
    return createHash('sha256').update(raw).digest('hex').substring(0, 16);
  }
}
