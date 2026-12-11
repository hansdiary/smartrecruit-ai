import { randomBytes } from 'crypto';

export function slugify(input: string): string {
  const base = input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'org';
}

export const withRandomSuffix = (slug: string): string =>
  `${slug}-${randomBytes(3).toString('hex')}`;
