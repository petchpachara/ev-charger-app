import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface StationSeed {
  name: string;
  latitude: number;
  longitude: number;
  address: string;
  operatingHoursStart: string;
  operatingHoursEnd: string;
  facilities: string[];
  connectors: {
    connectorType: 'AC_TYPE_2' | 'DC_CCS2' | 'DC_CHADEMO';
    powerKw: number;
    pricingTier: 'AC_STANDARD' | 'DC_FAST' | 'DC_ULTRA';
    ocppConnectorId: number;
    chargePointId: string;
  }[];
}

const stations: StationSeed[] = [
  {
    name: 'CentralWorld EV Station',
    latitude: 13.7466,
    longitude: 100.5392,
    address: '999/9 Rama I Rd, Pathum Wan, Bangkok 10330',
    operatingHoursStart: '06:00',
    operatingHoursEnd: '23:00',
    facilities: ['parking', 'wifi', 'cafe', 'restroom', 'shopping'],
    connectors: [
      {
        connectorType: 'DC_CCS2',
        powerKw: 150,
        pricingTier: 'DC_ULTRA',
        ocppConnectorId: 1,
        chargePointId: 'CP-CW-001',
      },
      {
        connectorType: 'DC_CCS2',
        powerKw: 50,
        pricingTier: 'DC_FAST',
        ocppConnectorId: 2,
        chargePointId: 'CP-CW-001',
      },
      {
        connectorType: 'AC_TYPE_2',
        powerKw: 22,
        pricingTier: 'AC_STANDARD',
        ocppConnectorId: 3,
        chargePointId: 'CP-CW-002',
      },
      {
        connectorType: 'AC_TYPE_2',
        powerKw: 22,
        pricingTier: 'AC_STANDARD',
        ocppConnectorId: 4,
        chargePointId: 'CP-CW-002',
      },
    ],
  },
  {
    name: 'EmQuartier EV Charging Hub',
    latitude: 13.7311,
    longitude: 100.5694,
    address: '693 Sukhumvit Rd, Khlong Tan Nuea, Watthana, Bangkok 10110',
    operatingHoursStart: '07:00',
    operatingHoursEnd: '22:00',
    facilities: ['parking', 'wifi', 'cafe', 'shopping'],
    connectors: [
      {
        connectorType: 'DC_CCS2',
        powerKw: 120,
        pricingTier: 'DC_ULTRA',
        ocppConnectorId: 1,
        chargePointId: 'CP-EMQ-001',
      },
      {
        connectorType: 'DC_CHADEMO',
        powerKw: 50,
        pricingTier: 'DC_FAST',
        ocppConnectorId: 2,
        chargePointId: 'CP-EMQ-001',
      },
      {
        connectorType: 'AC_TYPE_2',
        powerKw: 7.4,
        pricingTier: 'AC_STANDARD',
        ocppConnectorId: 1,
        chargePointId: 'CP-EMQ-002',
      },
    ],
  },
  {
    name: 'PTT Station Vibhavadi',
    latitude: 13.8283,
    longitude: 100.5614,
    address: '555 Vibhavadi Rangsit Rd, Chatuchak, Bangkok 10900',
    operatingHoursStart: '00:00',
    operatingHoursEnd: '23:59',
    facilities: ['parking', 'restroom', 'convenience_store'],
    connectors: [
      {
        connectorType: 'DC_CCS2',
        powerKw: 150,
        pricingTier: 'DC_ULTRA',
        ocppConnectorId: 1,
        chargePointId: 'CP-PTT-VBH-001',
      },
      {
        connectorType: 'DC_CCS2',
        powerKw: 50,
        pricingTier: 'DC_FAST',
        ocppConnectorId: 2,
        chargePointId: 'CP-PTT-VBH-001',
      },
    ],
  },
];

async function main(): Promise<void> {
  // Ensure the station schema exists
  await prisma.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS station`);

  console.log('Seeding station data...');

  // Resolve the operator user (canonical owner). Create a fallback if missing so
  // the seeded stations are actually owned by a real operator account.
  const operatorUser = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM "auth"."User" WHERE email = 'operator@test.com' LIMIT 1
  `;
  if (!operatorUser.length) {
    console.log('No operator user found — creating fallback operator@test.com');
    const created = await prisma.$queryRaw<{ id: string }[]>`
      INSERT INTO "auth"."User" (id, email, "passwordHash", status, "createdAt", "updatedAt")
      VALUES (gen_random_uuid(), 'operator@test.com', '$2b$10$dummyhash', 'ACTIVE', NOW(), NOW())
      ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
      RETURNING id
    `;
    operatorUser.push(created[0]);
  }
  const operatorId = operatorUser[0].id;
  console.log(`Using operator ID: ${operatorId}`);

  for (const stationData of stations) {
    // Upsert-like: check if station with same name exists
    const existing = await prisma.station.findFirst({
      where: { name: stationData.name },
    });

    let stationId: string;

    if (existing) {
      stationId = existing.id;
      // Backfill ownership for stations previously seeded with a random operatorId
      if (existing.operatorId !== operatorId) {
        await prisma.station.update({
          where: { id: stationId },
          data: { operatorId },
        });
        console.log(`  Reassigned station "${stationData.name}" to operator.`);
      } else {
        console.log(`  Station "${stationData.name}" already exists.`);
      }
    } else {
      // Create station with raw SQL for the geometry column
      const stationResult = await prisma.$queryRaw<{ id: string }[]>`
        INSERT INTO "station"."Station" (
          "id", "name", "location", "latitude", "longitude",
          "address", "operatingHoursStart", "operatingHoursEnd",
          "facilities", "isActive", "operatorId", "createdAt", "updatedAt"
        ) VALUES (
          gen_random_uuid(),
          ${stationData.name},
          ST_SetSRID(ST_MakePoint(${stationData.longitude}, ${stationData.latitude}), 4326),
          ${stationData.latitude},
          ${stationData.longitude},
          ${stationData.address},
          ${stationData.operatingHoursStart},
          ${stationData.operatingHoursEnd},
          ${stationData.facilities}::text[],
          true,
          ${operatorId}::uuid,
          NOW(),
          NOW()
        )
        RETURNING "id"
      `;

      stationId = stationResult[0].id;
      console.log(`  Created station "${stationData.name}" (${stationId})`);

      // Create connectors for this station
      for (const connector of stationData.connectors) {
        await prisma.$executeRaw`
          INSERT INTO "station"."Connector" (
            "id", "stationId", "connectorType", "powerKw", "pricingTier",
            "status", "ocppConnectorId", "chargePointId", "createdAt", "updatedAt"
          ) VALUES (
            gen_random_uuid(),
            ${stationId}::uuid,
            ${connector.connectorType}::"station"."ConnectorType",
            ${connector.powerKw}::float8,
            ${connector.pricingTier}::"station"."PricingTier",
            'AVAILABLE'::"station"."ConnectorStatus",
            ${connector.ocppConnectorId},
            ${connector.chargePointId},
            NOW(),
            NOW()
          )
        `;
      }

      console.log(`    Added ${stationData.connectors.length} connectors`);
    }

    // Ensure the operator → station ownership link exists (idempotent).
    // Canonical scope mechanism used by monitoring, alerts and the RBAC guard.
    const existingLink = await prisma.operatorStation.findFirst({
      where: { userId: operatorId, stationId },
    });
    if (!existingLink) {
      await prisma.operatorStation.create({
        data: { userId: operatorId, stationId },
      });
    }
  }

  // Seed zones
  const zones = [
    { name: 'Bangkok CBD', description: 'Central business district area including Silom, Sathorn, and Sukhumvit' },
    { name: 'Bangkok North', description: 'Northern Bangkok including Chatuchak, Don Mueang, and Rangsit' },
  ];

  for (const zone of zones) {
    await prisma.zone.upsert({
      where: { name: zone.name },
      update: {},
      create: zone,
    });
    console.log(`  Zone "${zone.name}" ready`);
  }

  console.log('Station seed completed.');
}

main()
  .catch((e) => {
    console.error('Station seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
