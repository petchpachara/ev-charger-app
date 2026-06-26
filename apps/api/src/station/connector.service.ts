import { Injectable } from '@nestjs/common';
import { PrismaService } from '../foundation/prisma';
import { DomainEventBus } from '../foundation/events';
import { NotFoundError } from '../foundation/http';
import { CreateConnectorDtoType, UpdateConnectorDtoType } from './dto';

@Injectable()
export class ConnectorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: DomainEventBus,
  ) {}

  async create(stationId: string, dto: CreateConnectorDtoType) {
    // Verify station exists
    const station = await this.prisma.station.findUnique({
      where: { id: stationId },
    });
    if (!station) {
      throw new NotFoundError('Station not found', 'STATION_NOT_FOUND');
    }

    const connector = await this.prisma.connector.create({
      data: {
        stationId,
        connectorType: dto.connectorType,
        powerKw: dto.powerKw,
        pricingTier: dto.pricingTier,
        status: dto.status ?? 'AVAILABLE',
        ocppConnectorId: dto.ocppConnectorId ?? null,
        chargePointId: dto.chargePointId ?? null,
      },
    });

    // Publish connector updated event
    const event = this.eventBus.createEvent('station.connector.updated', {
      connectorId: connector.id,
      stationId,
      status: connector.status,
      action: 'created',
    });
    this.eventBus.publish(event);

    return connector;
  }

  async update(stationId: string, id: string, dto: UpdateConnectorDtoType) {
    const connector = await this.prisma.connector.findFirst({
      where: { id, stationId },
    });
    if (!connector) {
      throw new NotFoundError('Connector not found', 'CONNECTOR_NOT_FOUND');
    }

    const updated = await this.prisma.connector.update({
      where: { id },
      data: dto,
    });

    // Publish connector updated event
    const event = this.eventBus.createEvent('station.connector.updated', {
      connectorId: updated.id,
      stationId,
      status: updated.status,
      previousStatus: connector.status,
      action: 'updated',
    });
    this.eventBus.publish(event);

    return updated;
  }

  async delete(stationId: string, id: string) {
    const connector = await this.prisma.connector.findFirst({
      where: { id, stationId },
    });
    if (!connector) {
      throw new NotFoundError('Connector not found', 'CONNECTOR_NOT_FOUND');
    }

    await this.prisma.connector.delete({ where: { id } });

    return { deleted: true };
  }
}
