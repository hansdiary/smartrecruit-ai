import { loadConfig } from './configuration';

const base = {
  DATABASE_URL: 'postgresql://x',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  JWT_REFRESH_SECRET: 'b'.repeat(40),
};

describe('loadConfig', () => {
  it('charge les valeurs par défaut', () => {
    const c = loadConfig(base as any);
    expect(c.port).toBe(3000);
    expect(c.jwt.refreshTtlDays).toBe(7);
    expect(c.isProd).toBe(false);
  });
  it('refuse des secrets trop courts', () => {
    expect(() => loadConfig({ ...base, JWT_ACCESS_SECRET: 'short' } as any)).toThrow(/32/);
  });
  it('refuse des secrets identiques', () => {
    expect(() => loadConfig({ ...base, JWT_REFRESH_SECRET: base.JWT_ACCESS_SECRET } as any)).toThrow(/différents/);
  });
  it('refuse les secrets par défaut en production', () => {
    expect(() =>
      loadConfig({ ...base, NODE_ENV: 'production', JWT_ACCESS_SECRET: 'change-me-' + 'a'.repeat(30) } as any),
    ).toThrow(/production/);
  });
  it('exige DATABASE_URL', () => {
    const { DATABASE_URL, ...rest } = base;
    expect(() => loadConfig(rest as any)).toThrow(/DATABASE_URL/);
  });
});
