import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS } from '../src/common/permissions';

const prisma = new PrismaClient();

async function main() {
  // 1. Permissions
  const keys = Object.values(PERMISSIONS);
  for (const key of keys) {
    await prisma.permission.upsert({ where: { key }, update: {}, create: { key } });
  }
  const permissions = await prisma.permission.findMany();
  const permId = new Map(permissions.map((p) => [p.key, p.id]));

  // 2. Rôles + matrice (resynchronisée à chaque seed : la matrice du code fait foi)
  for (const [roleKey, perms] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { key: roleKey as keyof typeof ROLE_PERMISSIONS },
      update: { name: ROLE_LABELS[roleKey as keyof typeof ROLE_LABELS] },
      create: { key: roleKey as keyof typeof ROLE_PERMISSIONS, name: ROLE_LABELS[roleKey as keyof typeof ROLE_LABELS] },
    });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: perms.map((p) => ({ roleId: role.id, permissionId: permId.get(p)! })),
    });
  }

  // 3. Forfaits
  await prisma.plan.upsert({
    where: { code: 'FREE' }, update: {},
    create: { code: 'FREE', name: 'Gratuit', priceCents: 0, maxJobOffers: 3, maxMembers: 3, aiEnabled: false },
  });
  await prisma.plan.upsert({
    where: { code: 'PRO' }, update: {},
    create: { code: 'PRO', name: 'Pro', priceCents: 4900, maxJobOffers: null, maxMembers: 25, aiEnabled: true },
  });

  // 4. Super admin initial (variables d'env, jamais de mot de passe par défaut en prod)
  const email = process.env.SEED_SUPERADMIN_EMAIL?.toLowerCase();
  const password = process.env.SEED_SUPERADMIN_PASSWORD;
  if (email && password) {
    if (password.length < 12) throw new Error('SEED_SUPERADMIN_PASSWORD: 12 caractères minimum');
    await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email, passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        firstName: 'Super', lastName: 'Admin', accountType: 'PLATFORM', emailVerifiedAt: new Date(),
      },
    });
    console.log(`Super admin prêt : ${email}`);
  } else {
    console.log('SEED_SUPERADMIN_EMAIL / SEED_SUPERADMIN_PASSWORD non définis : aucun super admin créé.');
  }
  console.log('Seed terminé.');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
