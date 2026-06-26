import { Injectable } from '@nestjs/common';
import { PrismaService } from '../foundation/prisma';
import { NotFoundError } from '../foundation/http';

export interface RateResult {
  pricingTier: string;
  connectorType: string;
  peakRatePerKwh: number;
  offPeakRatePerKwh: number;
  currentRate: number;
  period: 'peak' | 'off-peak';
  peakHoursStart: string;
  peakHoursEnd: string;
}

@Injectable()
export class PricingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Determine if a given time string (HH:MM) falls within a peak period.
   */
  isPeakHour(
    timeStr: string,
    configs: { peakHoursStart: string; peakHoursEnd: string }[],
  ): boolean {
    const timeMinutes = this.timeToMinutes(timeStr);

    return configs.some((config) => {
      const startMinutes = this.timeToMinutes(config.peakHoursStart);
      const endMinutes = this.timeToMinutes(config.peakHoursEnd);
      return timeMinutes >= startMinutes && timeMinutes < endMinutes;
    });
  }

  /**
   * Convert HH:MM string to total minutes since midnight.
   */
  timeToMinutes(time: string): number {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Get current time as HH:MM string.
   */
  getCurrentTimeStr(): string {
    const now = new Date();
    const hours = now.getHours().toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  }

  /**
   * Get all active pricing configs with current period indicator.
   */
  async getCurrentRates(): Promise<RateResult[]> {
    const configs = await this.prisma.pricingConfig.findMany({
      where: { isActive: true },
      orderBy: [{ pricingTier: 'asc' }, { peakHoursStart: 'asc' }],
    });

    const currentTime = this.getCurrentTimeStr();

    // Group by pricingTier to determine if current time is peak
    const tierGroups = new Map<
      string,
      { peakHoursStart: string; peakHoursEnd: string }[]
    >();
    for (const config of configs) {
      const existing = tierGroups.get(config.pricingTier) ?? [];
      existing.push({
        peakHoursStart: config.peakHoursStart,
        peakHoursEnd: config.peakHoursEnd,
      });
      tierGroups.set(config.pricingTier, existing);
    }

    return configs.map((config) => {
      const tierConfigs = tierGroups.get(config.pricingTier) ?? [];
      const isPeak = this.isPeakHour(currentTime, tierConfigs);

      return {
        pricingTier: config.pricingTier,
        connectorType: config.connectorType,
        peakRatePerKwh: config.peakRatePerKwh,
        offPeakRatePerKwh: config.offPeakRatePerKwh,
        currentRate: isPeak
          ? config.peakRatePerKwh
          : config.offPeakRatePerKwh,
        period: isPeak ? 'peak' : 'off-peak',
        peakHoursStart: config.peakHoursStart,
        peakHoursEnd: config.peakHoursEnd,
      };
    });
  }

  /**
   * Estimate cost for given pricing tier and kWh at current time.
   */
  async estimateCost(
    pricingTier: string,
    kwh: number,
  ): Promise<{
    pricingTier: string;
    kwh: number;
    rate: number;
    period: 'peak' | 'off-peak';
    estimatedCost: number;
  }> {
    const configs = await this.prisma.pricingConfig.findMany({
      where: { pricingTier, isActive: true },
    });

    if (configs.length === 0) {
      throw new NotFoundError(
        `Pricing tier "${pricingTier}" not found`,
        'PRICING_TIER_NOT_FOUND',
      );
    }

    const currentTime = this.getCurrentTimeStr();
    const isPeak = this.isPeakHour(currentTime, configs);
    const rate = isPeak
      ? configs[0].peakRatePerKwh
      : configs[0].offPeakRatePerKwh;

    return {
      pricingTier,
      kwh,
      rate,
      period: isPeak ? 'peak' : 'off-peak',
      estimatedCost: Math.round(kwh * rate * 100) / 100,
    };
  }

  /**
   * Calculate cost for a completed session. Uses session start time to determine period.
   */
  async calculateCost(
    pricingTier: string,
    kwh: number,
    idleFee: number,
    sessionStartTime: Date,
  ): Promise<{
    energyCost: number;
    idleFee: number;
    totalAmount: number;
    ratePerKwh: number;
    period: 'peak' | 'off-peak';
  }> {
    const configs = await this.prisma.pricingConfig.findMany({
      where: { pricingTier, isActive: true },
    });

    if (configs.length === 0) {
      throw new NotFoundError(
        `Pricing tier "${pricingTier}" not found`,
        'PRICING_TIER_NOT_FOUND',
      );
    }

    const hours = sessionStartTime
      .getHours()
      .toString()
      .padStart(2, '0');
    const minutes = sessionStartTime
      .getMinutes()
      .toString()
      .padStart(2, '0');
    const sessionTime = `${hours}:${minutes}`;

    const isPeak = this.isPeakHour(sessionTime, configs);
    const ratePerKwh = isPeak
      ? configs[0].peakRatePerKwh
      : configs[0].offPeakRatePerKwh;

    const energyCost = Math.round(kwh * ratePerKwh * 100) / 100;
    const totalAmount = Math.round((energyCost + idleFee) * 100) / 100;

    return {
      energyCost,
      idleFee,
      totalAmount,
      ratePerKwh,
      period: isPeak ? 'peak' : 'off-peak',
    };
  }
}
