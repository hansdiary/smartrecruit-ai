import { Injectable } from '@nestjs/common';
import { RoleKey } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionKey } from '../common/permissions';

/** Résout les permissions d'un rôle (cache mémoire court, les rôles changent rarement). */
@Injectable()
export class RbacService {
  private cache = new Map<RoleKey, { perms: Set<string>; at: number }>();
  private readonly ttlMs = 60_000;

  constructor(private readonly prisma: PrismaService) {}

  async getPermissions(role: RoleKey): Promise<Set<string>> {
    const hit = this.cache.get(role);
    if (hit && Date.now() - hit.at < this.ttlMs) return hit.perms;

    const rows = await this.prisma.rolePermission.findMany({
      where: { role: { key: role } },
      select: { permission: { select: { key: true } } },
    });
    const perms = new Set(rows.map((r) => r.permission.key));
    this.cache.set(role, { perms, at: Date.now() });
    return perms;
  }

  async hasAll(role: RoleKey, required: PermissionKey[]): Promise<boolean> {
    const perms = await this.getPermissions(role);
    return required.every((p) => perms.has(p));
  }

  clearCache() {
    this.cache.clear();
  }
}
