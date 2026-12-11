import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const svc = new PasswordService();
  it('hash argon2id vérifiable, et sel différent à chaque hash', async () => {
    const h1 = await svc.hash('Secret-Passw0rd');
    const h2 = await svc.hash('Secret-Passw0rd');
    expect(h1).toMatch(/^\$argon2id\$/);
    expect(h1).not.toBe(h2);
    expect(await svc.verify(h1, 'Secret-Passw0rd')).toBe(true);
    expect(await svc.verify(h1, 'wrong')).toBe(false);
  });
  it('verify ne lève pas sur un hash corrompu', async () => {
    expect(await svc.verify('not-a-hash', 'x')).toBe(false);
  });
});
