import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

/** Paramètres Argon2id recommandés par l'OWASP (19 MiB, 2 itérations). */
const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

@Injectable()
export class PasswordService {
  private dummyHash?: Promise<string>;

  hash(plain: string): Promise<string> {
    return argon2.hash(plain, ARGON2_OPTIONS);
  }

  async verify(hash: string, plain: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plain);
    } catch {
      return false;
    }
  }

  /**
   * Vérification factice quand l'email n'existe pas : le temps de réponse reste identique,
   * ce qui empêche de deviner quels emails sont inscrits.
   */
  async verifyDummy(plain: string): Promise<void> {
    this.dummyHash ??= this.hash('dummy-password-for-timing-equalization');
    await this.verify(await this.dummyHash, plain);
  }
}
