import { SetMetadata } from '@nestjs/common';
import { PermissionKey } from '../../rbac/permissions';

export const PERMISSIONS_KEY = 'requiredPermissions';
/** Toutes les permissions listées sont requises. */
export const RequirePermissions = (...permissions: PermissionKey[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
