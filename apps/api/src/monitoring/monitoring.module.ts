import { Module } from '@nestjs/common';
import { MonitoringController } from './monitoring.controller';
import { MonitoringService } from './monitoring.service';
import { AlertService } from './alert.service';

@Module({
  controllers: [MonitoringController],
  providers: [MonitoringService, AlertService],
  exports: [MonitoringService, AlertService],
})
export class MonitoringModule {}
