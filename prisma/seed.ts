import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const SALT_ROUNDS = 10;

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

  // Seed test users (idempotent via upsert on email)
  const operatorPassword = await bcrypt.hash('Test@1234', SALT_ROUNDS);
  const evOwnerPassword = await bcrypt.hash('Test@1234', SALT_ROUNDS);

  const operator = await prisma.user.upsert({
    where: { email: 'operator@test.com' },
    update: {},
    create: {
      email: 'operator@test.com',
      passwordHash: operatorPassword,
      displayName: 'Test Operator',
      userRoles: {
        create: [
          { roleId: stationOperatorRole.id },
          { roleId: evOwnerRole.id },
        ],
      },
    },
  });

  const evOwner = await prisma.user.upsert({
    where: { email: 'user@test.com' },
    update: {},
    create: {
      email: 'user@test.com',
      passwordHash: evOwnerPassword,
      displayName: 'Test EV Owner',
      userRoles: {
        create: { roleId: evOwnerRole.id },
      },
    },
  });

  console.log('Seeded users:', {
    operator: operator.id,
    evOwner: evOwner.id,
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
