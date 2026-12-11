import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { RoleKey } from '@prisma/client';
import { APP_CONFIG, AppConfig } from '../config/configuration';

export interface AccessTokenPayload {
  sub: string;
  typ: 'access';
  role: RoleKey;
  org: string | null;
  /** familyId de la session */
  fam: string;
}

export interface RefreshTokenPayload {
  sub: string;
  typ: 'refresh';
  fam: string;
  jti: string;
}

@Injectable()
export class TokenService {
  constructor(private readonly jwt: JwtService, @Inject(APP_CONFIG) private readonly config: AppConfig) {}

  get refreshTtlMs(): number {
    return this.config.jwt.refreshTtlDays * 24 * 60 * 60 * 1000;
  }

  signAccess(p: Omit<AccessTokenPayload, 'typ'>): Promise<string> {
    return this.jwt.signAsync(
      { ...p, typ: 'access' },
      { secret: this.config.jwt.accessSecret, expiresIn: this.config.jwt.accessTtl },
    );
  }

  /** `jti` = id de la ligne Session correspondante. */
  signRefresh(userId: string, familyId: string, jti: string): Promise<string> {
    return this.jwt.signAsync(
      { sub: userId, typ: 'refresh', fam: familyId },
      {
        secret: this.config.jwt.refreshSecret,
        expiresIn: `${this.config.jwt.refreshTtlDays}d`,
        jwtid: jti,
      },
    );
  }

  async verifyRefresh(token: string): Promise<RefreshTokenPayload> {
    try {
      const payload = await this.jwt.verifyAsync<RefreshTokenPayload>(token, {
        secret: this.config.jwt.refreshSecret,
      });
      if (payload.typ !== 'refresh' || !payload.jti || !payload.fam) throw new Error('bad payload');
      return payload;
    } catch {
      throw new UnauthorizedException('Refresh token invalide ou expiré');
    }
  }

  newId(): string {
    return randomUUID();
  }
}
