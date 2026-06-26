import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient();

interface ConnectorSeed {
  connectorType: 'AC_TYPE_2' | 'DC_CCS2' | 'DC_CHADEMO';
  powerKw: number;
  pricingTier: 'AC_STANDARD' | 'DC_FAST' | 'DC_ULTRA';
  ocppConnectorId: number;
  chargePointId: string;
}

interface StationSeed {
  name: string;
  latitude: number;
  longitude: number;
  address: string;
  operatingHoursStart: string;
  operatingHoursEnd: string;
  facilities: string[];
  connectors: ConnectorSeed[];
}

const stations: StationSeed[] = [
  // ─── Bangkok (10 stations) ──────────────────────────────────────────────────
  {
    name: 'Sathorn EV Hub',
    latitude: 13.7210,
    longitude: 100.5290,
    address: '120 Sathorn Rd, Silom, Bang Rak, Bangkok 10500',
    operatingHoursStart: '06:00',
    operatingHoursEnd: '23:00',
    facilities: ['parking', 'wifi', 'cafe', 'restroom'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 150, pricingTier: 'DC_ULTRA', ocppConnectorId: 1, chargePointId: 'CP-SAT-001' },
      { connectorType: 'DC_CCS2', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 2, chargePointId: 'CP-SAT-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 3, chargePointId: 'CP-SAT-002' },
    ],
  },
  {
    name: 'Sukhumvit Soi 24 Charging Station',
    latitude: 13.7230,
    longitude: 100.5680,
    address: '88 Sukhumvit Soi 24, Khlong Toei, Bangkok 10110',
    operatingHoursStart: '00:00',
    operatingHoursEnd: '23:59',
    facilities: ['parking', 'restroom', 'convenience_store'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 120, pricingTier: 'DC_ULTRA', ocppConnectorId: 1, chargePointId: 'CP-SUK-001' },
      { connectorType: 'DC_CHADEMO', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 2, chargePointId: 'CP-SUK-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 3, chargePointId: 'CP-SUK-002' },
      { connectorType: 'AC_TYPE_2', powerKw: 7.4, pricingTier: 'AC_STANDARD', ocppConnectorId: 4, chargePointId: 'CP-SUK-002' },
    ],
  },
  {
    name: 'Chatuchak Green Charge',
    latitude: 13.8000,
    longitude: 100.5535,
    address: '999 Phahonyothin Rd, Chatuchak, Bangkok 10900',
    operatingHoursStart: '06:00',
    operatingHoursEnd: '22:00',
    facilities: ['parking', 'wifi', 'restroom', 'shopping'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 150, pricingTier: 'DC_ULTRA', ocppConnectorId: 1, chargePointId: 'CP-CTJ-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 2, chargePointId: 'CP-CTJ-002' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 3, chargePointId: 'CP-CTJ-002' },
    ],
  },
  {
    name: 'Bangna Mega Charge',
    latitude: 13.6612,
    longitude: 100.6380,
    address: '39 Bangna-Trad Rd, Bang Na, Bangkok 10260',
    operatingHoursStart: '07:00',
    operatingHoursEnd: '22:00',
    facilities: ['parking', 'cafe', 'shopping', 'restroom'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 150, pricingTier: 'DC_ULTRA', ocppConnectorId: 1, chargePointId: 'CP-BNA-001' },
      { connectorType: 'DC_CCS2', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 2, chargePointId: 'CP-BNA-001' },
      { connectorType: 'DC_CHADEMO', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 3, chargePointId: 'CP-BNA-002' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 4, chargePointId: 'CP-BNA-002' },
    ],
  },
  {
    name: 'Thonburi EV Point',
    latitude: 13.7260,
    longitude: 100.4850,
    address: '456 Charansanitwong Rd, Thonburi, Bangkok 10600',
    operatingHoursStart: '06:00',
    operatingHoursEnd: '22:00',
    facilities: ['parking', 'restroom'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 1, chargePointId: 'CP-THB-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 2, chargePointId: 'CP-THB-001' },
    ],
  },
  {
    name: 'Ratchada EV Station',
    latitude: 13.7590,
    longitude: 100.5740,
    address: '555 Ratchadaphisek Rd, Huai Khwang, Bangkok 10310',
    operatingHoursStart: '00:00',
    operatingHoursEnd: '23:59',
    facilities: ['parking', 'wifi', 'restroom', 'convenience_store'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 120, pricingTier: 'DC_ULTRA', ocppConnectorId: 1, chargePointId: 'CP-RAT-001' },
      { connectorType: 'DC_CHADEMO', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 2, chargePointId: 'CP-RAT-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 3, chargePointId: 'CP-RAT-002' },
    ],
  },
  {
    name: 'Ladprao Power Charge',
    latitude: 13.7930,
    longitude: 100.5780,
    address: '789 Ladprao Rd, Wang Thonglang, Bangkok 10310',
    operatingHoursStart: '06:00',
    operatingHoursEnd: '23:00',
    facilities: ['parking', 'wifi', 'cafe'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 150, pricingTier: 'DC_ULTRA', ocppConnectorId: 1, chargePointId: 'CP-LPR-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 2, chargePointId: 'CP-LPR-002' },
      { connectorType: 'AC_TYPE_2', powerKw: 7.4, pricingTier: 'AC_STANDARD', ocppConnectorId: 3, chargePointId: 'CP-LPR-002' },
    ],
  },
  {
    name: 'Phra Khanong EV Spot',
    latitude: 13.7140,
    longitude: 100.5870,
    address: '23 Sukhumvit 71, Phra Khanong, Bangkok 10110',
    operatingHoursStart: '07:00',
    operatingHoursEnd: '21:00',
    facilities: ['parking', 'restroom'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 1, chargePointId: 'CP-PKN-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 2, chargePointId: 'CP-PKN-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 7.4, pricingTier: 'AC_STANDARD', ocppConnectorId: 3, chargePointId: 'CP-PKN-002' },
    ],
  },
  {
    name: 'Ramkhamhaeng University Charge',
    latitude: 13.7560,
    longitude: 100.6240,
    address: '2086 Ramkhamhaeng Rd, Hua Mak, Bang Kapi, Bangkok 10240',
    operatingHoursStart: '06:00',
    operatingHoursEnd: '22:00',
    facilities: ['parking', 'wifi', 'restroom'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 1, chargePointId: 'CP-RKH-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 2, chargePointId: 'CP-RKH-001' },
    ],
  },
  {
    name: 'Lat Phrao Expressway Station',
    latitude: 13.8120,
    longitude: 100.5920,
    address: '1234 Lat Phrao Rd, Lat Phrao, Bangkok 10230',
    operatingHoursStart: '00:00',
    operatingHoursEnd: '23:59',
    facilities: ['parking', 'restroom', 'convenience_store'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 150, pricingTier: 'DC_ULTRA', ocppConnectorId: 1, chargePointId: 'CP-LPH-001' },
      { connectorType: 'DC_CCS2', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 2, chargePointId: 'CP-LPH-001' },
      { connectorType: 'DC_CHADEMO', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 3, chargePointId: 'CP-LPH-002' },
    ],
  },
  // ─── Chumphon (2 stations) ─────────────────────────────────────────────────
  {
    name: 'Chumphon City Center Charge',
    latitude: 10.4930,
    longitude: 99.1800,
    address: '88 Tha Taphao Rd, Mueang Chumphon, Chumphon 86000',
    operatingHoursStart: '06:00',
    operatingHoursEnd: '22:00',
    facilities: ['parking', 'restroom', 'cafe'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 1, chargePointId: 'CP-CPN-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 2, chargePointId: 'CP-CPN-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 7.4, pricingTier: 'AC_STANDARD', ocppConnectorId: 3, chargePointId: 'CP-CPN-002' },
    ],
  },
  {
    name: 'Chumphon Highway Rest Stop',
    latitude: 10.5200,
    longitude: 99.1650,
    address: 'Phetkasem Rd (Hwy 4), Mueang Chumphon, Chumphon 86000',
    operatingHoursStart: '00:00',
    operatingHoursEnd: '23:59',
    facilities: ['parking', 'restroom', 'convenience_store'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 150, pricingTier: 'DC_ULTRA', ocppConnectorId: 1, chargePointId: 'CP-CPH-001' },
      { connectorType: 'DC_CCS2', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 2, chargePointId: 'CP-CPH-001' },
    ],
  },
  // ─── Chiang Mai (2 stations) ───────────────────────────────────────────────
  {
    name: 'Chiang Mai Old City Charge',
    latitude: 18.7880,
    longitude: 98.9930,
    address: '12 Ratchadamnoen Rd, Si Phum, Mueang Chiang Mai 50200',
    operatingHoursStart: '06:00',
    operatingHoursEnd: '22:00',
    facilities: ['parking', 'wifi', 'cafe', 'restroom'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 1, chargePointId: 'CP-CNX-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 2, chargePointId: 'CP-CNX-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 7.4, pricingTier: 'AC_STANDARD', ocppConnectorId: 3, chargePointId: 'CP-CNX-002' },
    ],
  },
  {
    name: 'Nimman EV Station',
    latitude: 18.7960,
    longitude: 98.9680,
    address: '45 Nimmanahaeminda Rd, Su Thep, Mueang Chiang Mai 50200',
    operatingHoursStart: '07:00',
    operatingHoursEnd: '23:00',
    facilities: ['parking', 'wifi', 'cafe', 'shopping'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 120, pricingTier: 'DC_ULTRA', ocppConnectorId: 1, chargePointId: 'CP-NIM-001' },
      { connectorType: 'DC_CHADEMO', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 2, chargePointId: 'CP-NIM-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 3, chargePointId: 'CP-NIM-002' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 4, chargePointId: 'CP-NIM-002' },
    ],
  },
  // ─── Ubon Ratchathani (2 stations) ─────────────────────────────────────────
  {
    name: 'Ubon City EV Hub',
    latitude: 15.2280,
    longitude: 104.8570,
    address: '555 Chayangkun Rd, Nai Mueang, Mueang Ubon Ratchathani 34000',
    operatingHoursStart: '06:00',
    operatingHoursEnd: '22:00',
    facilities: ['parking', 'restroom', 'convenience_store'],
    connectors: [
      { connectorType: 'DC_CCS2', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 1, chargePointId: 'CP-UBN-001' },
      { connectorType: 'DC_CHADEMO', powerKw: 50, pricingTier: 'DC_FAST', ocppConnectorId: 2, chargePointId: 'CP-UBN-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 3, chargePointId: 'CP-UBN-002' },
    ],
  },
  {
    name: 'UBU University Charge Point',
    latitude: 15.1210,
    longitude: 104.9020,
    address: '85 Sathollmark Rd, Warinchamrap, Ubon Ratchathani 34190',
    operatingHoursStart: '06:00',
    operatingHoursEnd: '21:00',
    facilities: ['parking', 'wifi', 'restroom'],
    connectors: [
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 1, chargePointId: 'CP-UBU-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 22, pricingTier: 'AC_STANDARD', ocppConnectorId: 2, chargePointId: 'CP-UBU-001' },
      { connectorType: 'AC_TYPE_2', powerKw: 7.4, pricingTier: 'AC_STANDARD', ocppConnectorId: 3, chargePointId: 'CP-UBU-002' },
    ],
  },
];

async function main(): Promise<void> {
  console.log('Seeding 16 stations across Thailand...');

  // Find the operator user
  const operatorUser = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM "auth"."User" WHERE email = 'operator@test.com' LIMIT 1
  `;

  if (!operatorUser.length) {
    console.error('No operator user found with email operator@test.com');
    console.log('Creating a fallback operator user...');
    // Create fallback operator if not found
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
    // Check if already exists
    const existing = await prisma.station.findFirst({
      where: { name: stationData.name },
    });

    if (existing) {
      console.log(`  Station "${stationData.name}" already exists, skipping.`);
      continue;
    }

    // Create station with PostGIS geometry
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

    const stationId = stationResult[0].id;
    console.log(`  Created station "${stationData.name}" (${stationId})`);

    // Create connectors
    for (const connector of stationData.connectors) {
      await prisma.$executeRaw`
        INSERT INTO "station"."Connector" (
          "id", "stationId", "connectorType", "powerKw", "pricingTier",
          "status", "ocppConnectorId", "chargePointId", "createdAt", "updatedAt"
        ) VALUES (
          gen_random_uuid(),
          ${stationId}::uuid,
          ${connector.connectorType}::"station"."ConnectorType",
          ${new Prisma.Decimal(connector.powerKw)},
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

  // ── Backfill operator → station ownership links (canonical scope mechanism) ──
  // The app's station-create path writes OperatorStation rows, but the seed only
  // set Station.operatorId. Monitoring/dashboard, the station list, alerts and the
  // RBAC station-scope guard all key off OperatorStation — so without these links
  // the operator dashboard shows empty/zero stats. Idempotent: skips existing links.
  const ownedStations = await prisma.station.findMany({
    where: { operatorId },
    select: { id: true },
  });
  let linked = 0;
  for (const s of ownedStations) {
    const existingLink = await prisma.operatorStation.findFirst({
      where: { userId: operatorId, stationId: s.id },
    });
    if (!existingLink) {
      await prisma.operatorStation.create({
        data: { userId: operatorId, stationId: s.id },
      });
      linked++;
    }
  }
  console.log(`Linked ${linked} station(s) to operator (OperatorStation).`);

  console.log('\nSeed completed successfully! 16 stations seeded across Thailand.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
