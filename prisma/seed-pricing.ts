import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Seed default TOU pricing configurations.
 * Each pricing tier has two peak periods: morning (08:00-10:00) and evening (17:00-20:00).
 */
async function main() {
  const tiers = [
    {
      connectorType: 'AC_TYPE_2',
      pricingTier: 'AC_STANDARD',
      peakRate: 7,
      offPeakRate: 5,
    },
    {
      connectorType: 'DC_CCS2',
      pricingTier: 'DC_FAST',
      peakRate: 11,
      offPeakRate: 8,
    },
    {
      connectorType: 'DC_CHADEMO',
      pricingTier: 'DC_ULTRA',
      peakRate: 14,
      offPeakRate: 11,
    },
  ];

  const peakPeriods = [
    { start: '08:00', end: '10:00' },
    { start: '17:00', end: '20:00' },
  ];

  for (const tier of tiers) {
    for (const period of peakPeriods) {
      await prisma.pricingConfig.upsert({
        where: {
          id: `${tier.pricingTier}-${period.start}`.replace(/:/g, ''),
        },
        update: {},
        create: {
          connectorType: tier.connectorType,
          pricingTier: tier.pricingTier,
          peakRatePerKwh: tier.peakRate,
          offPeakRatePerKwh: tier.offPeakRate,
          peakHoursStart: period.start,
          peakHoursEnd: period.end,
          isActive: true,
        },
      });
    }
  }

  console.log('✅ Pricing seed data created successfully');
}

main()
  .catch((e) => {
    console.error('❌ Pricing seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
