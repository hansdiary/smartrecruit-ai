import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { ListUsersQueryDto } from './dto/list-users.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Isolation multi-tenant : un utilisateur d'entreprise ne voit QUE les membres de son organisation
   * (le filtre vient du token vérifié, jamais d'un paramètre client). SUPER_ADMIN voit tout.
   */
  async list(actor: AuthUser, q: ListUsersQueryDto) {
    const search = q.search?.trim();
    const where: Prisma.UserWhereInput = {
      ...(actor.role === 'SUPER_ADMIN' ? {} : { memberships: { some: { organizationId: actor.organizationId! } } }),
      ...(search
        ? {
            OR: [
              { email: { contains: search, mode: 'insensitive' } },
              { firstName: { contains: search, mode: 'insensitive' } },
              { lastName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        select: {
          id: true, email: true, firstName: true, lastName: true, accountType: true, status: true,
          emailVerifiedAt: true, lastLoginAt: true, createdAt: true,
          memberships: {
            where: actor.role === 'SUPER_ADMIN' ? undefined : { organizationId: actor.organizationId! },
            select: { organizationId: true, status: true, role: { select: { key: true } } },
          },
        },
      }),
    ]);

    return {
      data: rows.map(({ memberships, ...u }) => ({
        ...u,
        memberships: memberships.map((m) => ({ organizationId: m.organizationId, status: m.status, role: m.role.key })),
      })),
      meta: { page: q.page, limit: q.limit, total, totalPages: Math.ceil(total / q.limit) },
    };
  }
}
