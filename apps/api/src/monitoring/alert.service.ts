import { Injectable } from '@nestjs/common';
import { PrismaService } from '../foundation/prisma';
import { OnDomainEvent, DomainEvent } from '../foundation/events';
import { NotFoundError, ForbiddenError } from '../foundation/http';
import type { PaginatedAlertsResponse } from './dto';

@Injectable()
export class AlertService {
  constructor(private readonly prisma: PrismaService) {}

  @OnDomainEvent('station.connector.updated')
  async handleConnectorUpdate(event: DomainEvent): Promise<void> {
    const { connectorId, stationId, status } = event.payload;

    if (status !== 'OFFLINE' && status !== 'FAULTED') {
      return;
    }

    const opStation = await this.prisma.operatorStation.findFirst({
      where: { stationId },
    });

    if (!opStation) {
      return;
    }

    await this.prisma.alert.create({
      data: {
        stationId,
        connectorId,
        operatorId: opStation.userId,
        type: status as 'OFFLINE' | 'FAULTED',
        message: `Connector ${connectorId.slice(0, 8)} is ${status}`,
        status: 'ACTIVE',
      },
    });
  }

  async findAlerts(
    operatorId: string,
    params: { page: number; limit: number },
  ): Promise<PaginatedAlertsResponse> {
    const { page, limit } = params;
    const skip = (page - 1) * limit;

    const [alerts, total] = await Promise.all([
      this.prisma.alert.findMany({
        where: { operatorId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.alert.count({ where: { operatorId } }),
    ]);

    return {
      items: alerts.map((alert) => ({
        id: alert.id,
        stationId: alert.stationId,
        connectorId: alert.connectorId,
        operatorId: alert.operatorId,
        type: alert.type,
        message: alert.message,
        status: alert.status,
        acknowledgedAt: alert.acknowledgedAt?.toISOString() ?? null,
        resolvedAt: alert.resolvedAt?.toISOString() ?? null,
        createdAt: alert.createdAt.toISOString(),
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async acknowledge(alertId: string, operatorId: string): Promise<void> {
    const alert = await this.prisma.alert.findUnique({
      where: { id: alertId },
    });

    if (!alert) {
      throw new NotFoundError('Alert not found', 'ALERT_NOT_FOUND');
    }

    if (alert.operatorId !== operatorId) {
      throw new ForbiddenError(
        'Cannot acknowledge another operator\'s alert',
        'ALERT_ACCESS_DENIED',
      );
    }

    await this.prisma.alert.update({
      where: { id: alertId },
      data: {
        status: 'ACKNOWLEDGED',
        acknowledgedAt: new Date(),
      },
    });
  }
}
