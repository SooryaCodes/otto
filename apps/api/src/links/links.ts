import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { HttpStatus } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { AppError } from '../common/errors.js';

/**
 * Signed links for people who never log in. A karigar's WhatsApp message carries a link;
 * the token says who he is and what he may see. Signed with LINK_SECRET, not the login secret.
 */
export type LinkClaims =
  | { kind: 'confirm'; partyId: string; weighingId: string; workshopId: string }
  | { kind: 'account'; partyId: string; workshopId: string }
  | { kind: 'record'; partyId: string; consentId: string; workshopId: string }
  /** A money entry to confirm. Opens the same confirm page (/c) as a weighing. */
  | { kind: 'money'; partyId: string; moneyId: string; workshopId: string }
  /** Sent to the guardian of a person under 18; partyId is the minor's. */
  | { kind: 'guardian'; partyId: string; workshopId: string };

@Injectable()
export class LinksService {
  private readonly jwt: JwtService;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.jwt = new JwtService({ secret: env.LINK_SECRET });
  }

  sign(claims: LinkClaims, expiresInDays = 30): string {
    return this.jwt.sign({ ...claims }, { expiresIn: `${expiresInDays}d` });
  }

  verify<K extends LinkClaims['kind']>(token: string, kind: K): Extract<LinkClaims, { kind: K }> {
    try {
      const claims = this.jwt.verify<LinkClaims>(token);
      if (claims.kind !== kind) throw new Error('wrong link kind');
      return claims as Extract<LinkClaims, { kind: K }>;
    } catch {
      throw new AppError('LINK_INVALID', 'This link is not valid or has expired. Ask for a new one.', HttpStatus.UNAUTHORIZED);
    }
  }

  /** For a page that serves more than one kind of link, such as the confirm page. */
  verifyOneOf<K extends LinkClaims['kind']>(token: string, kinds: readonly K[]): Extract<LinkClaims, { kind: K }> {
    try {
      const claims = this.jwt.verify<LinkClaims>(token);
      if (!(kinds as readonly string[]).includes(claims.kind)) throw new Error('wrong link kind');
      return claims as Extract<LinkClaims, { kind: K }>;
    } catch {
      throw new AppError('LINK_INVALID', 'This link is not valid or has expired. Ask for a new one.', HttpStatus.UNAUTHORIZED);
    }
  }

  confirmUrl(token: string) {
    return `${this.env.PUBLIC_WEB_URL}/c/${token}`;
  }

  accountUrl(token: string) {
    return `${this.env.PUBLIC_WEB_URL}/a?t=${token}`;
  }

  recordUrl(token: string) {
    return `${this.env.PUBLIC_WEB_URL}/records/${token}`;
  }

  guardianUrl(token: string) {
    return `${this.env.PUBLIC_WEB_URL}/g/${token}`;
  }

  /** The standalone privacy notice; public, so no token. */
  noticeUrl(lang: string) {
    return `${this.env.PUBLIC_WEB_URL}/n?lang=${lang}`;
  }
}

@Global()
@Module({ providers: [LinksService], exports: [LinksService] })
export class LinksModule {}
