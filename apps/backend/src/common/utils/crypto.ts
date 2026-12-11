import { createHash, randomBytes } from 'crypto';

export const sha256 = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

/** Token opaque à usage unique (envoyé par email), 256 bits d'entropie. */
export const generateOpaqueToken = (): string => randomBytes(32).toString('base64url');
