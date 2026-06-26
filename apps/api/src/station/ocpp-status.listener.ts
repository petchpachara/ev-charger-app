import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../foundation/prisma';
import { DomainEventBus, DomainEvent, OnDomainEvent } from '../foundation/events';

/** Valid ConnectorStatus enum values — must match Prisma/DB enum */
const VALID_CONNECTOR_STATUSES = new Set([
  'AVAILABLE',
  'OCCUPIED',
  'RESERVED',
  'MAINTENANCE',
  'OFFLINE',
  'FAULTED',
]);

@Injectable()
export class OcppStatusListener {
  private readonly logger = new Logger(OcppStatusListener.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: DomainEventBus,
  ) {}

  @OnDomainEvent('station.connector.statusChanged')
  async handleStatusChanged(event: DomainEvent): Promise<void> {
    const { connectorId, status } = event.payload;

    if (!connectorId || !status || !VALID_CONNECTOR_STATUSES.has(status)) {
      this.logger.warn(
        `Invalid payload for statusChanged: connectorId=${connectorId}, status=${status}`,
      );
      return;
    }

    await this.updateConnectorStatus(
      connectorId,
      status,
      'ocpp_status_change',
      event.correlationId,
    );
  }

  @OnDomainEvent('station.connector.offline')
  async handleOffline(event: DomainEvent): Promise<void> {
    const { connectorId } = event.payload;

    if (!connectorId) {
      this.logger.warn(`Invalid payload for offline: missing connectorId`);
      return;
    }

    await this.updateConnectorStatus(
      connectorId,
      'OFFLINE',
      'ocpp_offline',
      event.correlationId,
    );
  }

  @OnDomainEvent('station.connector.available')
  async handleAvailable(event: DomainEvent): Promise<void> {
    const { connectorId } = event.payload;

    if (!connectorId) {
      this.logger.warn(`Invalid payload for available: missing connectorId`);
      return;
    }

    await this.updateConnectorStatus(
      connectorId,
      'AVAILABLE',
      'ocpp_available',
      event.correlationId,
    );
  }

  /**
   * Shared logic: fetch connector, update status, publish event.
   */
  private async updateConnectorStatus(
    connectorId: string,
    newStatus: string,
    action: string,
    correlationId?: string,
  ): Promise<void> {
    const connector = await this.prisma.connector.findUnique({
      where: { id: connectorId },
    });
    if (!connector) return;

    const previousStatus = connector.status;

    await this.prisma.connector.update({
      where: { id: connectorId },
      data: { status: newStatus as any },
    });

    const updatedEvent = this.eventBus.createEvent(
      'station.connector.updated',
      {
        connectorId,
        stationId: connector.stationId,
        status: newStatus,
        previousStatus,
        action,
      },
      correlationId,
    );
    this.eventBus.publish(updatedEvent);
  }
}
