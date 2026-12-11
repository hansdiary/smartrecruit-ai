import { SetMetadata } from '@nestjs/common';
import { PermissionKey } from '../permissions';

export const PERMISSIONS_KEY = 'requiredPermissions';
/** L'utilisateur doit posséder TOUTES les permissions listées. */
export const RequirePermissions = (...permissions: PermissionKey[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
