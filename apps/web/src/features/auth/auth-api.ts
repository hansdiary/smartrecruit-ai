import { api } from '@/lib/api';
import type { AuthResponse, AuthUser, LoginHistoryItem, MessageResponse, Paginated, SessionItem } from '@/lib/types';
import type { RegisterCandidateInput, RegisterCompanyInput } from './schemas';

const pub = { auth: false } as const;

export const authApi = {
  login: (body: { email: string; password: string }) =>
    api<AuthResponse>('/auth/login', { method: 'POST', body, ...pub }),
  registerCompany: ({ confirmPassword: _c, ...body }: RegisterCompanyInput) =>
    api<MessageResponse>('/auth/register/company', {
      method: 'POST',
      body: { ...body, industry: body.industry || undefined },
      ...pub,
    }),
  registerCandidate: ({ confirmPassword: _c, ...body }: RegisterCandidateInput) =>
    api<MessageResponse>('/auth/register/candidate', { method: 'POST', body, ...pub }),
  verifyEmail: (token: string) => api<MessageResponse>('/auth/verify-email', { method: 'POST', body: { token }, ...pub }),
  resendVerification: (email: string) =>
    api<MessageResponse>('/auth/resend-verification', { method: 'POST', body: { email }, ...pub }),
  forgotPassword: (email: string) =>
    api<MessageResponse>('/auth/forgot-password', { method: 'POST', body: { email }, ...pub }),
  resetPassword: (token: string, password: string) =>
    api<MessageResponse>('/auth/reset-password', { method: 'POST', body: { token, password }, ...pub }),
  logout: () => api<void>('/auth/logout', { method: 'POST' }),
  logoutAll: () => api<{ revoked: number }>('/auth/logout-all', { method: 'POST' }),
  me: () => api<AuthUser>('/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    api<MessageResponse>('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } }),
  sessions: () => api<SessionItem[]>('/auth/sessions'),
  revokeSession: (id: string) => api<void>(`/auth/sessions/${id}`, { method: 'DELETE' }),
  loginHistory: (page: number, pageSize = 10) =>
    api<Paginated<LoginHistoryItem>>(`/auth/login-history?page=${page}&pageSize=${pageSize}`),
  updateProfile: (body: { firstName: string; lastName: string }) =>
    api<Pick<AuthUser, 'id' | 'email' | 'firstName' | 'lastName'>>('/users/me', { method: 'PATCH', body }),
};
