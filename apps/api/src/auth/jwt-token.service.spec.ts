import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { JwtTokenService } from './jwt-token.service.js';

describe('JwtTokenService', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('issues and verifies a signed access token', () => {
    vi.stubEnv('JWT_SECRET', 'a-local-test-secret-with-more-than-32-bytes');
    vi.stubEnv('JWT_EXPIRES_IN_SECONDS', '900');
    const service = new JwtTokenService();
    const issued = service.issue({ id: 'user-123', role: 'CLIENT' });
    const payload = service.verify(issued.accessToken);

    expect(issued.tokenType).toBe('Bearer');
    expect(issued.expiresIn).toBe(900);
    expect(payload.sub).toBe('user-123');
    expect(payload.role).toBe('CLIENT');
  });

  it('rejects a token whose signature was changed', () => {
    vi.stubEnv('JWT_SECRET', 'a-local-test-secret-with-more-than-32-bytes');
    const service = new JwtTokenService();
    const issued = service.issue({ id: 'user-123', role: 'CLIENT' });

    expect(() => service.verify(`${issued.accessToken.slice(0, -1)}x`)).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects secrets shorter than 32 bytes', () => {
    vi.stubEnv('JWT_SECRET', 'too-short');
    expect(() => new JwtTokenService().validateConfiguration()).toThrow(
      'JWT_SECRET must contain at least 32 bytes.',
    );
  });
});
