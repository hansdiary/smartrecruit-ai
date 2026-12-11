/**
 * Seed idempotent : rôles, permissions, matrice rôle→permission, forfaits et super administrateur.
 * Peut être relancé sans risque (upsert) ; la matrice est resynchronisée à chaque exécution.
 */
import { PrismaClient, RoleKey } from '@prisma/client';
import * as argon2 from 'argon2';
import { PERMISSIONS, ROLE_DEFINITIONS } from '../src/rbac/permissions';

const prisma = new PrismaClient();

const PLANS = [
  { code: 'STARTER', name: 'Starter', priceMonthlyCents: 0, maxMembers: 3, maxActiveJobs: 3, aiEnabled: false },
  { code: 'PRO', name: 'Pro', priceMonthlyCents: 4900, maxMembers: 15, maxActiveJobs: 25, aiEnabled: true },
  { code: 'BUSINESS', name: 'Business', priceMonthlyCents: 14900, maxMembers: 100, maxActiveJobs: 200, aiEnabled: true },
];

async function main(): Promise<void> {
  // 1. Permissions
  for (const key of Object.values(PERMISSIONS)) {
    await prisma.permission.upsert({ where: { key }, update: {}, create: { key } });
  }
  const permissions = await prisma.permission.findMany();
  const permissionId = new Map(permissions.map((p) => [p.key, p.id]));

  // 2. Rôles + matrice
  for (const [key, def] of Object.entries(ROLE_DEFINITIONS) as [RoleKey, (typeof ROLE_DEFINITIONS)[RoleKey]][]) {
    const role = await prisma.role.upsert({
      where: { key },
      update: { name: def.name, scope: def.scope, description: def.description },
      create: { key, name: def.name, scope: def.scope, description: def.description },
    });
    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
      prisma.rolePermission.createMany({
        data: def.permissions.map((p) => ({ roleId: role.id, permissionId: permissionId.get(p)! })),
      }),
    ]);
  }

  // 3. Forfaits
  for (const plan of PLANS) {
    await prisma.plan.upsert({ where: { code: plan.code }, update: plan, create: plan });
  }

  // 4. Super administrateur
  const email = process.env.SEED_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD;
  if (email && password) {
    const superAdminRole = await prisma.role.findUniqueOrThrow({ where: { key: RoleKey.SUPER_ADMIN } });
    const existing = await prisma.user.findUnique({ where: { email } });
    if (!existing) {
      await prisma.user.create({
        data: {
          email,
          passwordHash: await argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }),
          firstName: 'Super',
          lastName: 'Admin',
          emailVerifiedAt: new Date(),
          platformRoleId: superAdminRole.id,
        },
      });
      console.log(`Super administrateur créé : ${email}`);
    }
  } else {
    console.warn('SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD absents : aucun super admin créé.');
  }

  console.log(`Seed terminé : ${permissions.length} permissions, ${Object.keys(ROLE_DEFINITIONS).length} rôles, ${PLANS.length} forfaits.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
