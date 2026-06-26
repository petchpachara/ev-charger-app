import { Module } from '@nestjs/common';
import { PricingController } from './pricing.controller';
import { PricingService } from './pricing.service';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';
import { InvoiceController } from './invoice.controller';

@Module({
  controllers: [PricingController, PaymentController, InvoiceController],
  providers: [PricingService, PaymentService],
  exports: [PricingService, PaymentService],
})
export class PricingModule {}
