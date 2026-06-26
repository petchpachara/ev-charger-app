import { Module } from '@nestjs/common';
import { FoundationConfigModule } from './foundation/config/config.module';
import { PrismaModule } from './foundation/prisma';
import { FoundationLoggerModule } from './foundation/logger';
import { HealthModule } from './foundation/health';
import { PaymentModule } from './foundation/payment';
import { EventBusModule } from './foundation/events';
import { AuthModule } from './foundation/auth';
import { RedisModule } from './foundation/redis';
import { RealtimeModule } from './foundation/realtime';
import { OcppModule } from './foundation/ocpp';
import { StationModule } from './station';
import { DiscoveryModule } from './discovery';
import { BookingModule } from './booking';
import { ChargingModule } from './charging';
import { PricingModule } from './pricing';
import { MonitoringModule } from './monitoring';

@Module({
  imports: [
    FoundationConfigModule,
    PrismaModule,
    FoundationLoggerModule,
    HealthModule,
    PaymentModule,
    EventBusModule,
    AuthModule,
    RedisModule,
    RealtimeModule,
    OcppModule,
    StationModule,
    DiscoveryModule,
    BookingModule,
    ChargingModule,
    PricingModule,
    MonitoringModule,
  ],
})
export class AppModule {}
