import { Injectable } from '@nestjs/common';
import { PrismaService } from '../foundation/prisma';
import { NotFoundError, ConflictError } from '../foundation/http';
import { CreateZoneDtoType, AssignStationToZoneDtoType } from './dto';

@Injectable()
export class ZoneService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const zones = await this.prisma.zone.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { stationZones: true } } },
    });

    return zones.map((z) => ({
      id: z.id,
      name: z.name,
      description: z.description,
      stationCount: z._count.stationZones,
      createdAt: z.createdAt,
      updatedAt: z.updatedAt,
    }));
  }

  async create(dto: CreateZoneDtoType) {
    // Check for duplicate zone name
    const existing = await this.prisma.zone.findUnique({
      where: { name: dto.name },
    });
    if (existing) {
      throw new ConflictError(
        'Zone with this name already exists',
        'ZONE_NAME_CONFLICT',
      );
    }

    const zone = await this.prisma.zone.create({
      data: {
        name: dto.name,
        description: dto.description ?? null,
      },
    });

    return zone;
  }

  async assignStation(stationId: string, dto: AssignStationToZoneDtoType) {
    // Verify station exists
    const station = await this.prisma.station.findUnique({
      where: { id: stationId },
    });
    if (!station) {
      throw new NotFoundError('Station not found', 'STATION_NOT_FOUND');
    }

    // Verify zone exists
    const zone = await this.prisma.zone.findUnique({
      where: { id: dto.zoneId },
    });
    if (!zone) {
      throw new NotFoundError('Zone not found', 'ZONE_NOT_FOUND');
    }

    // Check if assignment already exists
    const existing = await this.prisma.stationZone.findUnique({
      where: {
        stationId_zoneId: { stationId, zoneId: dto.zoneId },
      },
    });
    if (existing) {
      throw new ConflictError(
        'Station already assigned to this zone',
        'STATION_ZONE_CONFLICT',
      );
    }

    const stationZone = await this.prisma.stationZone.create({
      data: { stationId, zoneId: dto.zoneId },
    });

    return stationZone;
  }
}
