import { describe, expect, it } from 'vitest';
import { normalizeEmailAddress } from './user-profile.service.js';

describe('normalizeEmailAddress', () => {
  it('trims surrounding whitespace and lowercases the identity value', () => {
    expect(normalizeEmailAddress('  Rafael.Campitelli@Example.COM  ')).toEqual({
      email: 'Rafael.Campitelli@Example.COM',
      emailNormalized: 'rafael.campitelli@example.com',
    });
  });

  it('preserves plus suffixes and dots instead of applying provider-specific rules', () => {
    expect(normalizeEmailAddress('User.Name+tag@example.com')).toEqual({
      email: 'User.Name+tag@example.com',
      emailNormalized: 'user.name+tag@example.com',
    });
  });

  it('rejects empty email values', () => {
    expect(() => normalizeEmailAddress('   ')).toThrow(TypeError);
  });
});
