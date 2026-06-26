import { Injectable } from '@nestjs/common';
import { PrismaService } from '../foundation/prisma';
import type { DashboardStationResponse, StatsResponse } from './dto';

@Injectable()
export class MonitoringService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(operatorId: string): Promise<DashboardStationResponse> {
    const opStations = await this.prisma.operatorStation.findMany({
      where: { userId: operatorId },
      select: { stationId: true },
    });
    const stationIds = opStations.map((s) => s.stationId);

    if (stationIds.length === 0) {
      return { stations: [] };
    }

    const stations = await this.prisma.station.findMany({
      where: { id: { in: stationIds } },
      include: { connectors: true },
    });

    return {
      stations: stations.map((station) => ({
        id: station.id,
        name: station.name,
        connectors: station.connectors.map((c) => ({
          id: c.id,
          connectorType: c.connectorType,
          powerKw: c.powerKw,
          status: c.status,
        })),
      })),
    };
  }

  async getStats(operatorId: string): Promise<StatsResponse> {
    const opStations = await this.prisma.operatorStation.findMany({
      where: { userId: operatorId },
      select: { stationId: true },
    });
    const stationIds = opStations.map((s) => s.stationId);

    if (stationIds.length === 0) {
      return { total: 0, available: 0, occupied: 0, offline: 0, faulted: 0, maintenance: 0 };
    }

    const stations = await this.prisma.station.findMany({
      where: { id: { in: stationIds } },
      include: { connectors: true },
    });

    const connectors = stations.flatMap((s) => s.connectors);

    return {
      total: connectors.length,
      available: connectors.filter((c) => c.status === 'AVAILABLE').length,
      occupied: connectors.filter((c) => c.status === 'OCCUPIED').length,
      offline: connectors.filter((c) => c.status === 'OFFLINE').length,
      faulted: connectors.filter((c) => c.status === 'FAULTED').length,
      maintenance: connectors.filter((c) => c.status === 'MAINTENANCE').length,
    };
  }
}
