import { loginSchema, passwordSchema, registerCompanySchema } from './schemas';

describe('schémas d’authentification', () => {
  it('applique la même politique de mot de passe que l’API', () => {
    expect(passwordSchema.safeParse('court1A').success).toBe(false);
    expect(passwordSchema.safeParse('sansmajuscule1').success).toBe(false);
    expect(passwordSchema.safeParse('SANSMINUSCULE1').success).toBe(false);
    expect(passwordSchema.safeParse('SansChiffreXX').success).toBe(false);
    expect(passwordSchema.safeParse('Valide12345').success).toBe(true);
  });

  it('exige des mots de passe identiques à l’inscription', () => {
    const base = {
      companyName: 'Acme',
      firstName: 'Ana',
      lastName: 'Rakoto',
      email: 'ana@acme.test',
      password: 'Valide12345',
    };
    expect(registerCompanySchema.safeParse({ ...base, confirmPassword: 'Autre12345A' }).success).toBe(false);
    expect(registerCompanySchema.safeParse({ ...base, confirmPassword: 'Valide12345' }).success).toBe(true);
  });

  it('refuse un email invalide', () => {
    expect(loginSchema.safeParse({ email: 'pas-un-email', password: 'x' }).success).toBe(false);
  });
});
