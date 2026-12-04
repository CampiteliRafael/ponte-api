import { createHash, timingSafeEqual } from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
export const CSRF_COOKIE_NAME = 'ponte_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

export function parseAllowedOrigins(value: string | undefined): string[] {
  if (!value || value.trim().length === 0) return [];

  const origins = value.split(',').map((entry) => entry.trim());
  if (origins.some((origin) => origin.length === 0)) {
    throw new TypeError('AUTH_ALLOWED_ORIGINS contains an empty origin.');
  }

  const normalized = origins.map((origin) => {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new TypeError('AUTH_ALLOWED_ORIGINS contains an invalid origin.');
    }
    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') ||
      parsed.origin !== origin ||
      parsed.username.length > 0 ||
      parsed.password.length > 0
    ) {
      throw new TypeError('AUTH_ALLOWED_ORIGINS must contain exact origins.');
    }
    return parsed.origin;
  });

  return [...new Set(normalized)];
}

function readCookie(
  rawHeader: string | string[] | undefined,
  name: string,
): string | null {
  if (!rawHeader) return null;
  const header = Array.isArray(rawHeader) ? rawHeader.join(';') : rawHeader;
  let cookieValue: string | null = null;
  for (const item of header.split(';')) {
    const separator = item.indexOf('=');
    if (separator < 0 || item.slice(0, separator).trim() !== name) continue;
    if (cookieValue !== null) return null;
    cookieValue = item.slice(separator + 1).trim();
  }
  return cookieValue;
}

function tokensMatch(
  cookieToken: string | null,
  headerToken: string | undefined,
): boolean {
  if (!cookieToken || !headerToken) return false;
  const cookieDigest = createHash('sha256').update(cookieToken).digest();
  const headerDigest = createHash('sha256').update(headerToken).digest();
  return timingSafeEqual(cookieDigest, headerDigest);
}

export function createAuthSecurityMiddleware(
  allowedOrigins: readonly string[],
) {
  const allowed = new Set(allowedOrigins);
  return (
    request: IncomingMessage,
    _response: ServerResponse,
    next: (error?: Error) => void,
  ): void => {
    if (!UNSAFE_METHODS.has(request.method ?? '')) {
      next();
      return;
    }

    const origin = request.headers.origin;
    if (typeof origin !== 'string' || !allowed.has(origin)) {
      next(new ForbiddenException('Request origin is not allowed.'));
      return;
    }

    const csrfCookie = readCookie(request.headers.cookie, CSRF_COOKIE_NAME);
    const csrfHeader = request.headers[CSRF_HEADER_NAME];
    const headerToken =
      typeof csrfHeader === 'string'
        ? csrfHeader
        : Array.isArray(csrfHeader) && csrfHeader.length === 1
          ? csrfHeader[0]
          : undefined;
    if (!tokensMatch(csrfCookie, headerToken)) {
      next(new ForbiddenException('CSRF validation failed.'));
      return;
    }

    next();
  };
}
