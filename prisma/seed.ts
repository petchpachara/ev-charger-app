import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  // Ensure the auth schema exists
  await prisma.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS auth`);

  // Seed roles (idempotent via upsert)
  const evOwnerRole = await prisma.role.upsert({
    where: { name: 'EV_OWNER' },
    update: {},
    create: { name: 'EV_OWNER' },
  });

  const stationOperatorRole = await prisma.role.upsert({
    where: { name: 'STATION_OPERATOR' },
    update: {},
    create: { name: 'STATION_OPERATOR' },
  });

  console.log('Seeded roles:', {
    evOwner: evOwnerRole.id,
    stationOperator: stationOperatorRole.id,
  });
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
