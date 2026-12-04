import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import {
  createAuthSecurityMiddleware,
  parseAllowedOrigins,
} from './auth-security.middleware.js';

function invoke(
  middleware: ReturnType<typeof createAuthSecurityMiddleware>,
  options: {
    method?: string;
    origin?: string;
    cookie?: string;
    csrfHeader?: string | string[];
  } = {},
) {
  const next = vi.fn();
  const request = {
    method: options.method ?? 'POST',
    headers: {
      ...(options.origin ? { origin: options.origin } : {}),
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...(options.csrfHeader ? { 'x-csrf-token': options.csrfHeader } : {}),
    },
  };
  middleware(request as never, {} as never, next);
  return next;
}

describe('auth security middleware', () => {
  it('parses and deduplicates exact HTTP origins', () => {
    expect(
      parseAllowedOrigins(
        'http://localhost:3000, https://app.example.test,http://localhost:3000',
      ),
    ).toEqual(['http://localhost:3000', 'https://app.example.test']);
  });

  it('requires HTTPS origins in production', () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      expect(() => parseAllowedOrigins('http://app.example.test')).toThrow(
        TypeError,
      );
      expect(parseAllowedOrigins('https://app.example.test')).toEqual([
        'https://app.example.test',
      ]);
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('rejects paths, credentials, malformed and empty origin entries', () => {
    for (const value of [
      'http://localhost:3000/path',
      'https://user:pass@example.test',
      'not-an-origin',
      'http://localhost:3000,',
    ]) {
      expect(() => parseAllowedOrigins(value)).toThrow(TypeError);
    }
  });

  it('allows safe methods without requiring CSRF headers', () => {
    const next = invoke(
      createAuthSecurityMiddleware(['https://app.example.test']),
      { method: 'GET' },
    );
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects missing and untrusted origins', () => {
    const middleware = createAuthSecurityMiddleware([
      'https://app.example.test',
    ]);
    expect(invoke(middleware).mock.calls[0]?.[0]).toBeInstanceOf(
      ForbiddenException,
    );
    expect(
      invoke(middleware, {
        origin: 'https://attacker.example',
        cookie: 'ponte_csrf=token',
        csrfHeader: 'token',
      }).mock.calls[0]?.[0],
    ).toBeInstanceOf(ForbiddenException);
  });

  it('requires matching CSRF cookie and header on unsafe methods', () => {
    const middleware = createAuthSecurityMiddleware([
      'https://app.example.test',
    ]);
    for (const [cookie, header] of [
      ['', 'token'],
      ['ponte_csrf=token', 'wrong'],
      ['ponte_csrf=token', ''],
    ]) {
      const next = invoke(middleware, {
        origin: 'https://app.example.test',
        cookie,
        csrfHeader: header,
      });
      expect(next.mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenException);
    }
  });

  it('rejects duplicate CSRF cookie names as ambiguous', () => {
    const next = invoke(
      createAuthSecurityMiddleware(['https://app.example.test']),
      {
        origin: 'https://app.example.test',
        cookie: 'ponte_csrf=first-token; ponte_csrf=second-token',
        csrfHeader: 'first-token',
      },
    );
    expect(next.mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenException);
  });

  it('rejects duplicate CSRF header values as ambiguous', () => {
    const next = invoke(
      createAuthSecurityMiddleware(['https://app.example.test']),
      {
        origin: 'https://app.example.test',
        cookie: 'ponte_csrf=token',
        csrfHeader: ['token', 'attacker-token'],
      },
    );
    expect(next.mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenException);
  });

  it('accepts matching CSRF values from an allowed origin', () => {
    const next = invoke(
      createAuthSecurityMiddleware(['https://app.example.test']),
      {
        origin: 'https://app.example.test',
        cookie: 'other=value; ponte_csrf=opaque-token',
        csrfHeader: 'opaque-token',
      },
    );
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });
});
