import { z } from 'zod';

/** Même politique que l'API (PASSWORD_REGEX côté NestJS). */
export const passwordSchema = z
  .string()
  .min(10, 'Au moins 10 caractères')
  .max(128, '128 caractères maximum')
  .regex(/[a-z]/, 'Au moins une minuscule')
  .regex(/[A-Z]/, 'Au moins une majuscule')
  .regex(/\d/, 'Au moins un chiffre');

const email = z.string().trim().min(1, 'Email requis').email('Adresse email invalide');
const name = (label: string) => z.string().trim().min(1, `${label} requis`).max(100);

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Mot de passe requis'),
});

const person = {
  firstName: name('Prénom'),
  lastName: name('Nom'),
  email,
  password: passwordSchema,
  confirmPassword: z.string(),
};

const matchPasswords = <T extends { password: string; confirmPassword: string }>(data: T) =>
  data.password === data.confirmPassword;
const mismatch = { message: 'Les mots de passe ne correspondent pas', path: ['confirmPassword'] };

export const registerCompanySchema = z
  .object({
    companyName: z.string().trim().min(2, 'Nom de l’entreprise requis').max(150),
    industry: z.string().trim().max(120).optional(),
    ...person,
  })
  .refine(matchPasswords, mismatch);

export const registerCandidateSchema = z.object(person).refine(matchPasswords, mismatch);

export const emailSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine(matchPasswords, mismatch);

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Mot de passe actuel requis'),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine(matchPasswords, mismatch);

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterCompanyInput = z.infer<typeof registerCompanySchema>;
export type RegisterCandidateInput = z.infer<typeof registerCandidateSchema>;
export type EmailInput = z.infer<typeof emailSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
