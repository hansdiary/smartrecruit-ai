import { Injectable } from '@nestjs/common';
import { RoleKey } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

const CACHE_TTL_SECONDS = 300;

@Injectable()
export class RbacService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** Permissions d'un rôle, lues en base (source de vérité) et mises en cache Redis 5 minutes. */
  async getPermissionsForRole(role: RoleKey): Promise<string[]> {
    const cacheKey = `rbac:role:${role}`;
    const cached = await this.redis.getJson<string[]>(cacheKey);
    if (cached) return cached;

    const rows = await this.prisma.rolePermission.findMany({
      where: { role: { key: role } },
      select: { permission: { select: { key: true } } },
    });
    const permissions = rows.map((r) => r.permission.key).sort();
    await this.redis.setJson(cacheKey, permissions, CACHE_TTL_SECONDS);
    return permissions;
  }

  async hasAll(role: RoleKey, required: string[]): Promise<boolean> {
    if (required.length === 0) return true;
    const granted = new Set(await this.getPermissionsForRole(role));
    return required.every((p) => granted.has(p));
  }

  /** À appeler après toute modification des permissions d'un rôle. */
  async invalidateRole(role: RoleKey): Promise<void> {
    await this.redis.client.del(`rbac:role:${role}`);
  }
}
