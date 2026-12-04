import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';

export interface JwtPayload {
  sub: string;
  role: string;
  iat: number;
  exp: number;
}

@Injectable()
export class JwtTokenService {
  private readonly secret = process.env.JWT_SECRET ?? '';
  private readonly expiresInSeconds = Number(
    process.env.JWT_EXPIRES_IN_SECONDS ?? 900,
  );

  validateConfiguration(): void {
    if (!this.secret || Buffer.byteLength(this.secret, 'utf8') < 32) {
      throw new TypeError('JWT_SECRET must contain at least 32 bytes.');
    }
    if (
      !Number.isSafeInteger(this.expiresInSeconds) ||
      this.expiresInSeconds < 60 ||
      this.expiresInSeconds > 86_400
    ) {
      throw new TypeError(
        'JWT_EXPIRES_IN_SECONDS must be between 60 and 86400.',
      );
    }
  }

  issue(user: { id: string; role: string }): {
    accessToken: string;
    tokenType: 'Bearer';
    expiresIn: number;
  } {
    this.validateConfiguration();
    const now = Math.floor(Date.now() / 1000);
    const header = this.encode({ alg: 'HS256', typ: 'JWT' });
    const payload = this.encode({
      sub: user.id,
      role: user.role,
      iat: now,
      exp: now + this.expiresInSeconds,
    });
    const content = `${header}.${payload}`;
    const signature = this.sign(content);
    return {
      accessToken: `${content}.${signature}`,
      tokenType: 'Bearer',
      expiresIn: this.expiresInSeconds,
    };
  }

  verify(token: string): JwtPayload {
    this.validateConfiguration();
    const parts = token.split('.');
    if (parts.length !== 3)
      throw new UnauthorizedException('Invalid or expired access token.');
    const [headerPart, payloadPart, signature] = parts;
    const expected = this.sign(`${headerPart}.${payloadPart}`);
    const actualBuffer = Buffer.from(signature, 'base64url');
    const expectedBuffer = Buffer.from(expected, 'base64url');
    if (
      actualBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(actualBuffer, expectedBuffer)
    ) {
      throw new UnauthorizedException('Invalid or expired access token.');
    }
    try {
      const header = JSON.parse(
        Buffer.from(headerPart, 'base64url').toString('utf8'),
      ) as Record<string, unknown>;
      const payload = JSON.parse(
        Buffer.from(payloadPart, 'base64url').toString('utf8'),
      ) as JwtPayload;
      const now = Math.floor(Date.now() / 1000);
      if (
        header.alg !== 'HS256' ||
        header.typ !== 'JWT' ||
        typeof payload.sub !== 'string' ||
        typeof payload.role !== 'string' ||
        !Number.isSafeInteger(payload.exp) ||
        payload.exp <= now ||
        !Number.isSafeInteger(payload.iat) ||
        payload.iat > now + 60
      ) {
        throw new Error('Invalid token claims.');
      }
      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token.');
    }
  }

  private sign(value: string): string {
    return createHmac('sha256', this.secret).update(value).digest('base64url');
  }

  private encode(value: object): string {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
  }
}
