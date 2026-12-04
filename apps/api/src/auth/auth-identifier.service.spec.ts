import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AuthIdentifierConfigurationError,
  AuthIdentifierService,
} from './auth-identifier.service.js';

const ACTIVE_SECRET = Buffer.alloc(32, 1).toString('base64');
const PREVIOUS_SECRET = Buffer.alloc(32, 2).toString('base64');

function configureActiveKey(): void {
  vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION', 'v2');
  vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64', ACTIVE_SECRET);
  vi.stubEnv('AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION', '');
  vi.stubEnv('AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64', '');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('AuthIdentifierService', () => {
  it('derives deterministic identifiers for equal inputs', () => {
    configureActiveKey();

    const first = new AuthIdentifierService().deriveForWrite(
      'user@example.com',
      'ACCOUNT',
    );
    const second = new AuthIdentifierService().deriveForWrite(
      'user@example.com',
      'ACCOUNT',
    );

    expect(first).toEqual(second);
    expect(first.version).toBe('v2');
    expect(first.digest).toMatch(/^[a-f0-9]{64}$/);
  });

  it('preserves the established persisted HMAC derivation output', () => {
    configureActiveKey();

    expect(
      new AuthIdentifierService().deriveForWrite('user@example.com', 'ACCOUNT'),
    ).toEqual({
      version: 'v2',
      digest:
        'b1a99b5e262a4844e0c59429502dd73fd3f1d6881b4bc5a1c1a857dbfdc30433',
    });
  });

  it('normalizes account email before deriving its identifier', () => {
    configureActiveKey();

    const service = new AuthIdentifierService();

    expect(
      service.deriveForWrite('  User.Name+tag@Example.COM ', 'ACCOUNT'),
    ).toEqual(service.deriveForWrite('user.name+tag@example.com', 'ACCOUNT'));
  });

  it('separates account and IP identifiers cryptographically', () => {
    configureActiveKey();

    const service = new AuthIdentifierService();

    expect(service.deriveForWrite('same-value', 'ACCOUNT').digest).not.toBe(
      service.deriveForWrite('203.0.113.10', 'IP').digest,
    );
  });

  it('normalizes equivalent IPv6 representations before deriving identifiers', () => {
    configureActiveKey();

    const service = new AuthIdentifierService();

    expect(service.deriveForWrite('2001:0DB8:0:0:0:0:0:1', 'IP')).toEqual(
      service.deriveForWrite('2001:db8::1', 'IP'),
    );
  });

  it('normalizes IPv4-mapped IPv6 addresses to the IPv4 identity', () => {
    configureActiveKey();

    const service = new AuthIdentifierService();

    expect(service.deriveForWrite('::ffff:192.0.2.10', 'IP')).toEqual(
      service.deriveForWrite('192.0.2.10', 'IP'),
    );
    expect(service.deriveForWrite('::ffff:c000:20a', 'IP')).toEqual(
      service.deriveForWrite('192.0.2.10', 'IP'),
    );
  });

  it.each(['not-an-ip', '192.0.2.999', 'fe80::1%eth0', '192.000.2.10'])(
    'rejects invalid or ambiguous IP input: %s',
    (ip) => {
      configureActiveKey();

      expect(() =>
        new AuthIdentifierService().deriveForWrite(ip, 'IP'),
      ).toThrow(TypeError);
    },
  );

  it('derives a different identifier for a different key version', () => {
    configureActiveKey();
    const active = new AuthIdentifierService().deriveForWrite(
      'user@example.com',
      'ACCOUNT',
    );

    vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION', 'v3');
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64', ACTIVE_SECRET);
    const rotated = new AuthIdentifierService().deriveForWrite(
      'user@example.com',
      'ACCOUNT',
    );

    expect(rotated.version).toBe('v3');
    expect(rotated.digest).not.toBe(active.digest);
  });

  it('returns the previous identifier for lookup but never for writes', () => {
    configureActiveKey();
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION', 'v1');
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64', PREVIOUS_SECRET);

    const service = new AuthIdentifierService();
    const lookup = service.deriveForLookup('203.0.113.10', 'IP');
    const write = service.deriveForWrite('203.0.113.10', 'IP');

    expect(lookup.active.version).toBe('v2');
    expect(lookup.previous?.version).toBe('v1');
    expect(write.version).toBe('v2');
    expect(write).toEqual(lookup.active);
  });

  it('omits the previous candidate when no previous key is configured', () => {
    configureActiveKey();

    expect(
      new AuthIdentifierService().deriveForLookup(
        'user@example.com',
        'ACCOUNT',
      ),
    ).not.toHaveProperty('previous');
  });

  it('fails closed when the active key is missing', () => {
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION', '');
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64', '');

    expect(() =>
      new AuthIdentifierService().deriveForWrite('user@example.com', 'ACCOUNT'),
    ).toThrow(AuthIdentifierConfigurationError);
  });

  it('rejects an incomplete previous key configuration', () => {
    configureActiveKey();
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION', 'v1');

    expect(() =>
      new AuthIdentifierService().deriveForLookup(
        'user@example.com',
        'ACCOUNT',
      ),
    ).toThrow(AuthIdentifierConfigurationError);
  });

  it('rejects duplicate key versions', () => {
    configureActiveKey();
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION', 'v2');
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64', PREVIOUS_SECRET);

    expect(() =>
      new AuthIdentifierService().deriveForLookup(
        'user@example.com',
        'ACCOUNT',
      ),
    ).toThrow(AuthIdentifierConfigurationError);
  });

  it('rejects malformed key version identifiers', () => {
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION', 'invalid/version');
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64', ACTIVE_SECRET);

    expect(() =>
      new AuthIdentifierService().deriveForWrite('user@example.com', 'ACCOUNT'),
    ).toThrow(AuthIdentifierConfigurationError);
  });

  it('rejects secrets shorter than 256 bits and malformed base64', () => {
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION', 'v2');
    vi.stubEnv(
      'AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64',
      Buffer.alloc(16, 1).toString('base64'),
    );

    expect(() =>
      new AuthIdentifierService().deriveForWrite('user@example.com', 'ACCOUNT'),
    ).toThrow(AuthIdentifierConfigurationError);

    vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64', 'not-base64!');

    expect(() =>
      new AuthIdentifierService().deriveForWrite('user@example.com', 'ACCOUNT'),
    ).toThrow(AuthIdentifierConfigurationError);
  });

  it('rejects identical active and previous secrets', () => {
    configureActiveKey();
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION', 'v1');
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64', ACTIVE_SECRET);

    expect(() =>
      new AuthIdentifierService().deriveForLookup(
        'user@example.com',
        'ACCOUNT',
      ),
    ).toThrow(AuthIdentifierConfigurationError);
  });

  it('rejects empty values and unsupported purposes', () => {
    configureActiveKey();
    const service = new AuthIdentifierService();

    expect(() => service.deriveForWrite('', 'ACCOUNT')).toThrow(TypeError);
    expect(() => service.deriveForWrite('value', 'OTHER' as never)).toThrow(
      TypeError,
    );
  });

  it('does not expose raw values in configuration errors', () => {
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION', 'v2');
    vi.stubEnv('AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64', 'secret-value');

    let error: Error | undefined;
    try {
      new AuthIdentifierService().deriveForWrite(
        'private-user@example.com',
        'ACCOUNT',
      );
    } catch (caught) {
      error = caught as Error;
    }

    expect(error).toBeInstanceOf(AuthIdentifierConfigurationError);
    expect(error?.message).not.toContain('secret-value');
    expect(error?.message).not.toContain('private-user@example.com');
  });
});
