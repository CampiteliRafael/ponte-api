import { describe, expect, it } from 'vitest';
import {
  hashEmailVerificationToken,
  InvalidEmailVerificationTokenError,
} from './email-verification.service.js';

describe('hashEmailVerificationToken', () => {
  it('returns a deterministic SHA-256 digest instead of the raw token', () => {
    const token = 'A'.repeat(43);
    const digest = hashEmailVerificationToken(token);

    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toBe(token);
    expect(hashEmailVerificationToken(token)).toBe(digest);
  });

  it('produces different hashes for different tokens', () => {
    expect(hashEmailVerificationToken('A'.repeat(43))).not.toBe(
      hashEmailVerificationToken('B'.repeat(43)),
    );
  });

  it('rejects tokens outside the generated base64url format', () => {
    expect(() => hashEmailVerificationToken('invalid')).toThrow(
      InvalidEmailVerificationTokenError,
    );
  });
});
