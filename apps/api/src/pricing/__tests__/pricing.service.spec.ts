import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { PricingService } from '../pricing.service';
import { PrismaService } from '../../foundation/prisma';
import { NotFoundError } from '../../foundation/http';

const mockPrismaService: any = {
  pricingConfig: {
    findMany: vi.fn(),
  },
};

describe('PricingService', () => {
  let service: PricingService;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PricingService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<PricingService>(PricingService);
  });

  describe('timeToMinutes', () => {
    it('should convert 00:00 to 0', () => {
      expect(service.timeToMinutes('00:00')).toBe(0);
    });

    it('should convert 08:00 to 480', () => {
      expect(service.timeToMinutes('08:00')).toBe(480);
    });

    it('should convert 17:30 to 1050', () => {
      expect(service.timeToMinutes('17:30')).toBe(1050);
    });

    it('should convert 23:59 to 1439', () => {
      expect(service.timeToMinutes('23:59')).toBe(1439);
    });
  });

  describe('isPeakHour', () => {
    const configs = [
      { peakHoursStart: '08:00', peakHoursEnd: '10:00' },
      { peakHoursStart: '17:00', peakHoursEnd: '20:00' },
    ];

    it('should return true for 08:00 (start of morning peak)', () => {
      expect(service.isPeakHour('08:00', configs)).toBe(true);
    });

    it('should return true for 09:30 (within morning peak)', () => {
      expect(service.isPeakHour('09:30', configs)).toBe(true);
    });

    it('should return false for 10:00 (end of morning peak — exclusive)', () => {
      expect(service.isPeakHour('10:00', configs)).toBe(false);
    });

    it('should return true for 17:00 (start of evening peak)', () => {
      expect(service.isPeakHour('17:00', configs)).toBe(true);
    });

    it('should return true for 19:59 (within evening peak)', () => {
      expect(service.isPeakHour('19:59', configs)).toBe(true);
    });

    it('should return false for 20:00 (end of evening peak — exclusive)', () => {
      expect(service.isPeakHour('20:00', configs)).toBe(false);
    });

    it('should return false for 12:00 (off-peak)', () => {
      expect(service.isPeakHour('12:00', configs)).toBe(false);
    });

    it('should return false for 07:59 (just before morning peak)', () => {
      expect(service.isPeakHour('07:59', configs)).toBe(false);
    });

    it('should return false for empty configs', () => {
      expect(service.isPeakHour('09:00', [])).toBe(false);
    });
  });

  describe('getCurrentRates', () => {
    it('should return rates with period indicator', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue([
        {
          pricingTier: 'AC_STANDARD',
          connectorType: 'AC_TYPE_2',
          peakRatePerKwh: 7,
          offPeakRatePerKwh: 5,
          peakHoursStart: '08:00',
          peakHoursEnd: '10:00',
          isActive: true,
        },
        {
          pricingTier: 'AC_STANDARD',
          connectorType: 'AC_TYPE_2',
          peakRatePerKwh: 7,
          offPeakRatePerKwh: 5,
          peakHoursStart: '17:00',
          peakHoursEnd: '20:00',
          isActive: true,
        },
      ]);

      const result = await service.getCurrentRates();

      expect(result).toHaveLength(2);
      expect(result[0].pricingTier).toBe('AC_STANDARD');
      expect(result[0].period).toMatch(/^(peak|off-peak)$/);
      expect(result[0].currentRate).toBeGreaterThan(0);
    });

    it('should return empty array when no active configs', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue([]);

      const result = await service.getCurrentRates();
      expect(result).toEqual([]);
    });
  });

  describe('estimateCost', () => {
    it('should calculate estimated cost at off-peak rate', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue([
        {
          pricingTier: 'DC_FAST',
          connectorType: 'DC_CCS2',
          peakRatePerKwh: 11,
          offPeakRatePerKwh: 8,
          peakHoursStart: '08:00',
          peakHoursEnd: '10:00',
          isActive: true,
        },
        {
          pricingTier: 'DC_FAST',
          connectorType: 'DC_CCS2',
          peakRatePerKwh: 11,
          offPeakRatePerKwh: 8,
          peakHoursStart: '17:00',
          peakHoursEnd: '20:00',
          isActive: true,
        },
      ]);

      // Mock time to be off-peak (12:00)
      vi.spyOn(service, 'getCurrentTimeStr').mockReturnValue('12:00');

      const result = await service.estimateCost('DC_FAST', 30);

      expect(result.pricingTier).toBe('DC_FAST');
      expect(result.kwh).toBe(30);
      expect(result.rate).toBe(8);
      expect(result.period).toBe('off-peak');
      expect(result.estimatedCost).toBe(240);
    });

    it('should calculate estimated cost at peak rate', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue([
        {
          pricingTier: 'DC_FAST',
          connectorType: 'DC_CCS2',
          peakRatePerKwh: 11,
          offPeakRatePerKwh: 8,
          peakHoursStart: '08:00',
          peakHoursEnd: '10:00',
          isActive: true,
        },
        {
          pricingTier: 'DC_FAST',
          connectorType: 'DC_CCS2',
          peakRatePerKwh: 11,
          offPeakRatePerKwh: 8,
          peakHoursStart: '17:00',
          peakHoursEnd: '20:00',
          isActive: true,
        },
      ]);

      vi.spyOn(service, 'getCurrentTimeStr').mockReturnValue('09:00');

      const result = await service.estimateCost('DC_FAST', 30);

      expect(result.rate).toBe(11);
      expect(result.period).toBe('peak');
      expect(result.estimatedCost).toBe(330);
    });

    it('should throw NotFoundError for unknown pricing tier', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue([]);

      await expect(
        service.estimateCost('UNKNOWN_TIER', 10),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('calculateCost', () => {
    const configs = [
      {
        pricingTier: 'DC_FAST',
        connectorType: 'DC_CCS2',
        peakRatePerKwh: 11,
        offPeakRatePerKwh: 8,
        peakHoursStart: '08:00',
        peakHoursEnd: '10:00',
        isActive: true,
      },
      {
        pricingTier: 'DC_FAST',
        connectorType: 'DC_CCS2',
        peakRatePerKwh: 11,
        offPeakRatePerKwh: 8,
        peakHoursStart: '17:00',
        peakHoursEnd: '20:00',
        isActive: true,
      },
    ];

    it('should calculate peak cost correctly', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue(configs);

      // Session started at 09:00 (peak)
      const sessionStart = new Date('2024-01-04T09:00:00');
      const result = await service.calculateCost('DC_FAST', 25, 10, sessionStart);

      expect(result.ratePerKwh).toBe(11);
      expect(result.energyCost).toBe(275);
      expect(result.idleFee).toBe(10);
      expect(result.totalAmount).toBe(285);
      expect(result.period).toBe('peak');
    });

    it('should calculate off-peak cost correctly', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue(configs);

      // Session started at 14:00 (off-peak)
      const sessionStart = new Date('2024-01-04T14:00:00');
      const result = await service.calculateCost('DC_FAST', 25, 0, sessionStart);

      expect(result.ratePerKwh).toBe(8);
      expect(result.energyCost).toBe(200);
      expect(result.idleFee).toBe(0);
      expect(result.totalAmount).toBe(200);
      expect(result.period).toBe('off-peak');
    });

    it('should include idle fee in total', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue(configs);

      const sessionStart = new Date('2024-01-04T14:00:00');
      const result = await service.calculateCost('DC_FAST', 10, 50, sessionStart);

      expect(result.energyCost).toBe(80);
      expect(result.idleFee).toBe(50);
      expect(result.totalAmount).toBe(130);
    });

    it('should throw NotFoundError for unknown pricing tier', async () => {
      mockPrismaService.pricingConfig.findMany.mockResolvedValue([]);

      await expect(
        service.calculateCost('UNKNOWN', 10, 0, new Date()),
      ).rejects.toThrow(NotFoundError);
    });
  });
});
