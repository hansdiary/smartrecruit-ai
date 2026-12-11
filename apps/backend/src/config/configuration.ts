/** Lecture + validation stricte des variables d'environnement au démarrage. */
export interface AppConfig {
  nodeEnv: string;
  isProd: boolean;
  port: number;
  frontendUrl: string;
  corsOrigins: string[];
  jwt: { accessSecret: string; refreshSecret: string; accessTtl: string; refreshTtlDays: number };
  tokens: { emailVerificationTtlHours: number; passwordResetTtlMinutes: number };
  mail: { host: string; port: number; user?: string; pass?: string; from: string };
  throttle: { ttlSeconds: number; limit: number };
}

function required(env: NodeJS.ProcessEnv, key: string): string {
  const v = env[key];
  if (!v) throw new Error(`Variable d'environnement manquante : ${key}`);
  return v;
}

function num(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const raw = env[key];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${key} doit être un nombre positif`);
  return n;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const isProd = nodeEnv === 'production';
  const accessSecret = required(env, 'JWT_ACCESS_SECRET');
  const refreshSecret = required(env, 'JWT_REFRESH_SECRET');
  required(env, 'DATABASE_URL');

  if (accessSecret.length < 32 || refreshSecret.length < 32) {
    throw new Error('JWT_ACCESS_SECRET et JWT_REFRESH_SECRET doivent faire au moins 32 caractères');
  }
  if (accessSecret === refreshSecret) {
    throw new Error('JWT_ACCESS_SECRET et JWT_REFRESH_SECRET doivent être différents');
  }
  if (isProd && /change-me/i.test(accessSecret + refreshSecret)) {
    throw new Error('Secrets JWT par défaut interdits en production');
  }

  const frontendUrl = env.FRONTEND_URL ?? 'http://localhost:5173';
  return {
    nodeEnv,
    isProd,
    port: num(env, 'PORT', 3000),
    frontendUrl,
    corsOrigins: (env.CORS_ORIGINS ?? frontendUrl).split(',').map((s) => s.trim()).filter(Boolean),
    jwt: {
      accessSecret,
      refreshSecret,
      accessTtl: env.JWT_ACCESS_TTL ?? '15m',
      refreshTtlDays: num(env, 'JWT_REFRESH_TTL_DAYS', 7),
    },
    tokens: {
      emailVerificationTtlHours: num(env, 'EMAIL_VERIFICATION_TTL_HOURS', 24),
      passwordResetTtlMinutes: num(env, 'PASSWORD_RESET_TTL_MINUTES', 60),
    },
    mail: {
      host: env.SMTP_HOST ?? 'localhost',
      port: num(env, 'SMTP_PORT', 1025),
      user: env.SMTP_USER || undefined,
      pass: env.SMTP_PASS || undefined,
      from: env.MAIL_FROM ?? 'SmartRecruit AI <no-reply@smartrecruit.local>',
    },
    throttle: { ttlSeconds: num(env, 'THROTTLE_TTL_SECONDS', 60), limit: num(env, 'THROTTLE_LIMIT', 100) },
  };
}

export const APP_CONFIG = 'APP_CONFIG';
