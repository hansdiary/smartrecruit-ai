export type RoleKey = 'SUPER_ADMIN' | 'COMPANY_ADMIN' | 'RECRUITER' | 'HIRING_MANAGER' | 'CANDIDATE';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: RoleKey;
  organization: { id: string; name: string; slug: string } | null;
  permissions: string[];
}

export interface AuthResponse {
  accessToken: string;
  expiresIn: number;
  user: AuthUser;
}

export interface SessionItem {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current: boolean;
}

export type LoginResult =
  | 'SUCCESS'
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_NOT_VERIFIED'
  | 'ACCOUNT_SUSPENDED'
  | 'ORGANIZATION_SUSPENDED'
  | 'NO_ACCESS';

export interface LoginHistoryItem {
  id: string;
  result: LoginResult;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MessageResponse {
  message: string;
}
