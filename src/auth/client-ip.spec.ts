import { describe, expect, it } from 'vitest';
import {
  InvalidForwardedHeaderError,
  parseTrustedProxyCidrs,
  resolveClientIp,
} from './client-ip.js';

describe('resolveClientIp', () => {
  it('ignores forwarded headers when no trusted proxy is configured', () => {
    expect(
      resolveClientIp('198.51.100.4', { xForwardedFor: '203.0.113.10' }, []),
    ).toBe('198.51.100.4');
  });

  it('ignores forwarded headers when the immediate peer is not trusted', () => {
    expect(
      resolveClientIp('198.51.100.4', { xForwardedFor: '203.0.113.10' }, [
        '10.0.0.0/8',
      ]),
    ).toBe('198.51.100.4');
  });

  it('walks the X-Forwarded-For chain right to left through trusted proxies', () => {
    expect(
      resolveClientIp('10.0.0.5', { xForwardedFor: '203.0.113.10, 10.0.0.2' }, [
        '10.0.0.0/8',
      ]),
    ).toBe('203.0.113.10');
  });

  it('stops at first untrusted hop and ignores spoofed values to its left', () => {
    expect(
      resolveClientIp(
        '10.0.0.5',
        { xForwardedFor: '192.0.2.200, 198.51.100.7, 10.0.0.2' },
        ['10.0.0.0/8'],
      ),
    ).toBe('198.51.100.7');
  });

  it('supports the standardized Forwarded header with bracketed IPv6 and port', () => {
    expect(
      resolveClientIp(
        '2001:db8:ffff::2',
        {
          forwarded: 'for="[2001:db8::10]:4711", for="[2001:db8:ffff::1]"',
        },
        ['2001:db8:ffff::/48'],
      ),
    ).toBe('2001:db8::10');
  });

  it('rejects simultaneous Forwarded and X-Forwarded-For headers', () => {
    expect(() =>
      resolveClientIp(
        '10.0.0.5',
        {
          forwarded: 'for=203.0.113.10',
          xForwardedFor: '203.0.113.10',
        },
        ['10.0.0.0/8'],
      ),
    ).toThrow(InvalidForwardedHeaderError);
  });

  it('rejects malformed forwarded addresses', () => {
    expect(() =>
      resolveClientIp('10.0.0.5', { xForwardedFor: 'unknown, 10.0.0.2' }, [
        '10.0.0.0/8',
      ]),
    ).toThrow(InvalidForwardedHeaderError);
  });

  it('rejects forwarded chains longer than ten addresses', () => {
    const chain = Array.from(
      { length: 11 },
      (_, index) => `10.0.0.${index + 1}`,
    ).join(', ');

    expect(() =>
      resolveClientIp('10.0.0.12', { xForwardedFor: chain }, ['10.0.0.0/8']),
    ).toThrow(InvalidForwardedHeaderError);
  });

  it('rejects forwarded headers larger than four KiB', () => {
    expect(() =>
      resolveClientIp(
        '10.0.0.5',
        { xForwardedFor: `10.0.0.2, ${' '.repeat(4 * 1024)}` },
        ['10.0.0.0/8'],
      ),
    ).toThrow(InvalidForwardedHeaderError);
  });

  it('rejects an empty forwarded header from a trusted proxy', () => {
    expect(() =>
      resolveClientIp('10.0.0.5', { xForwardedFor: '' }, ['10.0.0.0/8']),
    ).toThrow(InvalidForwardedHeaderError);
  });

  it('validates all configured CIDRs after a trusted match', () => {
    expect(() =>
      resolveClientIp('10.0.0.5', { xForwardedFor: '203.0.113.10' }, [
        '10.0.0.0/8',
        'invalid-cidr',
      ]),
    ).toThrow(TypeError);
  });

  it('rejects invalid trusted proxy CIDR configuration', () => {
    expect(() =>
      resolveClientIp('10.0.0.5', { xForwardedFor: '203.0.113.10' }, [
        '10.0.0.0/99',
      ]),
    ).toThrow(TypeError);
  });
});

describe('parseTrustedProxyCidrs', () => {
  it('returns an empty allowlist when no proxies are configured', () => {
    expect(parseTrustedProxyCidrs(undefined)).toEqual([]);
    expect(parseTrustedProxyCidrs('  ')).toEqual([]);
  });

  it('parses, trims and de-duplicates configured CIDRs', () => {
    expect(
      parseTrustedProxyCidrs(' 10.0.0.0/8, 2001:db8::/32,10.0.0.0/8 '),
    ).toEqual(['10.0.0.0/8', '2001:db8::/32']);
  });

  it('rejects empty entries and invalid CIDRs at startup', () => {
    expect(() => parseTrustedProxyCidrs('10.0.0.0/8,')).toThrow(TypeError);
    expect(() => parseTrustedProxyCidrs('not-a-cidr')).toThrow(TypeError);
  });
});
