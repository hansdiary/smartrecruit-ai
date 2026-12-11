import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ProfilePage } from '@/features/account/ProfilePage';
import { SecurityPage } from '@/features/account/SecurityPage';
import { GuestOnly, HomeRedirect, RequireAuth, RequireRole } from '@/features/auth/guards';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegisterCandidatePage } from '@/features/auth/pages/RegisterCandidatePage';
import { RegisterCompanyPage } from '@/features/auth/pages/RegisterCompanyPage';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';
import { VerifyEmailPage } from '@/features/auth/pages/VerifyEmailPage';
import { SpaceHome } from '@/features/spaces/SpaceHome';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />

      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterCompanyPage />} />
        <Route path="/register/candidate" element={<RegisterCandidatePage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      {/* Accessibles connecté ou non : ouverts depuis un email. */}
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route element={<RequireRole roles={['SUPER_ADMIN']} />}>
            <Route path="/admin" element={<SpaceHome />} />
          </Route>
          <Route element={<RequireRole roles={['COMPANY_ADMIN']} />}>
            <Route path="/company" element={<SpaceHome />} />
          </Route>
          <Route element={<RequireRole roles={['RECRUITER', 'HIRING_MANAGER']} />}>
            <Route path="/recruitment" element={<SpaceHome />} />
          </Route>
          <Route element={<RequireRole roles={['CANDIDATE']} />}>
            <Route path="/candidate" element={<SpaceHome />} />
          </Route>
          <Route path="/account/profile" element={<ProfilePage />} />
          <Route path="/account/security" element={<SecurityPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
