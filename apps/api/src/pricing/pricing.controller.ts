import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { PricingService } from './pricing.service';
import { EstimatePricingDto } from './dto';
import { ZodValidationPipe } from '../foundation/http/zod-validation.pipe';
import { JwtAuthGuard } from '../foundation/auth/guards/jwt-auth.guard';

@Controller('pricing')
@UseGuards(JwtAuthGuard)
export class PricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Get('current-rate')
  async getCurrentRate() {
    const rates = await this.pricingService.getCurrentRates();
    return { rates };
  }

  @Get('estimate')
  async estimate(
    @Query('pricingTier') pricingTier: string,
    @Query('kwh') kwh: string,
  ) {
    const validated = EstimatePricingDto.parse({ pricingTier, kwh });
    return this.pricingService.estimateCost(
      validated.pricingTier,
      validated.kwh,
    );
  }
}
