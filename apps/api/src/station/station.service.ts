import { Injectable } from '@nestjs/common';
import { PrismaService } from '../foundation/prisma';
import { DomainEventBus } from '../foundation/events';
import { NotFoundError } from '../foundation/http';
import { CreateStationDtoType, UpdateStationDtoType } from './dto';

@Injectable()
export class StationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: DomainEventBus,
  ) {}

  async create(dto: CreateStationDtoType, operatorId: string) {
    // Use transaction to ensure station + operator link are atomic
    const stationId = await this.prisma.withTransaction(async (tx) => {
      // Raw query for PostGIS point insertion
      const result = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO station."Station" (
          id, name, latitude, longitude, address,
          "operatingHoursStart", "operatingHoursEnd", facilities,
          "isActive", "operatorId", location, "createdAt", "updatedAt"
        ) VALUES (
          gen_random_uuid(),
          ${dto.name},
          ${dto.latitude},
          ${dto.longitude},
          ${dto.address ?? null},
          ${dto.operatingHoursStart ?? null},
          ${dto.operatingHoursEnd ?? null},
          ${dto.facilities ?? []}::text[],
          true,
          ${operatorId}::uuid,
          ST_SetSRID(ST_MakePoint(${dto.longitude}, ${dto.latitude}), 4326),
          NOW(),
          NOW()
        )
        RETURNING id::text
      `;

      const id = result[0].id;

      // Link operator to station for scope check (within same transaction)
      await tx.operatorStation.create({
        data: { userId: operatorId, stationId: id },
      });

      return id;
    });

    // Publish domain event (after commit)
    const event = this.eventBus.createEvent('station.station.registered', {
      stationId,
      name: dto.name,
      operatorId,
    });
    this.eventBus.publish(event);

    return this.findOne(stationId);
  }

  async findAll(params: {
    page?: number;
    limit?: number;
    isActive?: boolean;
    operatorId?: string;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100); // Cap: 1–100
    const skip = (page - 1) * limit;

    const where: { isActive?: boolean; id?: { in: string[] } } = {};
    if (params.isActive !== undefined) {
      where.isActive = params.isActive;
    }

    // Scope to the operator's own stations (canonical ownership = OperatorStation join).
    // Keeps the list consistent with /monitoring/stats and /monitoring/dashboard.
    if (params.operatorId) {
      const opStations = await this.prisma.operatorStation.findMany({
        where: { userId: params.operatorId },
        select: { stationId: true },
      });
      const stationIds = opStations.map((s) => s.stationId);

      if (stationIds.length === 0) {
        return {
          items: [],
          meta: { total: 0, page, limit, totalPages: 0 },
        };
      }
      where.id = { in: stationIds };
    }

    const [stations, total] = await Promise.all([
      this.prisma.station.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: { select: { connectors: true } },
        },
      }) as Promise<any[]>,
      this.prisma.station.count({ where }),
    ]);

    const data = stations.map((s: any) => ({
      id: s.id,
      name: s.name,
      latitude: s.latitude,
      longitude: s.longitude,
      address: s.address,
      operatingHoursStart: s.operatingHoursStart,
      operatingHoursEnd: s.operatingHoursEnd,
      facilities: s.facilities,
      isActive: s.isActive,
      operatorId: s.operatorId,
      connectorCount: s._count.connectors,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));

    return {
      items: data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const station = await this.prisma.station.findUnique({
      where: { id },
      include: {
        connectors: true,
        _count: { select: { connectors: true } },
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
      operatorId: station.operatorId,
      connectorCount: station._count.connectors,
      connectors: station.connectors,
      createdAt: station.createdAt,
      updatedAt: station.updatedAt,
    };
  }

  async update(id: string, dto: UpdateStationDtoType) {
    const station = await this.prisma.station.findUnique({ where: { id } });
    if (!station) {
      throw new NotFoundError('Station not found', 'STATION_NOT_FOUND');
    }

    // If coordinates change, update via raw query for PostGIS
    if (dto.latitude !== undefined || dto.longitude !== undefined) {
      const lat = dto.latitude ?? station.latitude;
      const lng = dto.longitude ?? station.longitude;

      await this.prisma.$queryRaw`
        UPDATE station."Station"
        SET latitude = ${lat},
            longitude = ${lng},
            location = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326),
            "updatedAt" = NOW()
        WHERE id = ${id}::uuid
      `;
    }

    // Update remaining fields via Prisma if any non-geo fields provided
    const { latitude, longitude, ...nonGeoFields } = dto;

    if (Object.keys(nonGeoFields).length > 0) {
      await this.prisma.station.update({
        where: { id },
        data: nonGeoFields,
      });
    }

    return this.findOne(id);
  }
}
