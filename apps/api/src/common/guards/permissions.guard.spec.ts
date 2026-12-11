import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleKey } from '@prisma/client';
import { PermissionsGuard } from './permissions.guard';

function context(user: unknown): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('PermissionsGuard', () => {
  const user = { userId: 'u', sessionId: 's', organizationId: 'o', role: RoleKey.HIRING_MANAGER };

  it('laisse passer une route sans permission requise', async () => {
    const reflector = { getAllAndOverride: () => undefined } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector, { hasAll: jest.fn() } as never);
    await expect(guard.canActivate(context(user))).resolves.toBe(true);
  });

  it('refuse si le rôle ne possède pas toutes les permissions', async () => {
    const reflector = { getAllAndOverride: () => ['jobs:create'] } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector, { hasAll: jest.fn().mockResolvedValue(false) } as never);
    await expect(guard.canActivate(context(user))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('autorise si le rôle possède les permissions', async () => {
    const reflector = { getAllAndOverride: () => ['jobs:read'] } as unknown as Reflector;
    const rbac = { hasAll: jest.fn().mockResolvedValue(true) };
    const guard = new PermissionsGuard(reflector, rbac as never);
    await expect(guard.canActivate(context(user))).resolves.toBe(true);
    expect(rbac.hasAll).toHaveBeenCalledWith(RoleKey.HIRING_MANAGER, ['jobs:read']);
  });
});
