import { BadRequestException } from '@nestjs/common';
import type { ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import {
  createClientIpMiddleware,
  type ClientIpRequest,
} from './client-ip.middleware.js';

function createRequest(
  remoteAddress: string,
  headers: ClientIpRequest['headers'] = {},
): ClientIpRequest {
  return {
    socket: { remoteAddress },
    headers,
  } as ClientIpRequest;
}

describe('createClientIpMiddleware', () => {
  it('sets the observed peer address when no proxy is trusted', () => {
    const request = createRequest('198.51.100.4', {
      'x-forwarded-for': '203.0.113.10',
    });
    const next = vi.fn();

    createClientIpMiddleware()(request, {} as ServerResponse, next);

    expect(request.clientIp).toBe('198.51.100.4');
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });

  it('sets the resolved client address behind trusted proxies', () => {
    const request = createRequest('10.0.0.5', {
      'x-forwarded-for': '203.0.113.10, 10.0.0.2',
    });
    const next = vi.fn();

    createClientIpMiddleware(['10.0.0.0/8'])(
      request,
      {} as ServerResponse,
      next,
    );

    expect(request.clientIp).toBe('203.0.113.10');
    expect(next).toHaveBeenCalledWith();
  });

  it('returns a generic 400 for malformed trusted headers', () => {
    const request = createRequest('10.0.0.5', {
      'x-forwarded-for': 'unknown',
    });
    const next = vi.fn();

    createClientIpMiddleware(['10.0.0.0/8'])(
      request,
      {} as ServerResponse,
      next,
    );

    expect(request.clientIp).toBeUndefined();
    expect(next).toHaveBeenCalledOnce();
    expect(next.mock.calls[0][0]).toBeInstanceOf(BadRequestException);
    expect((next.mock.calls[0][0] as BadRequestException).getStatus()).toBe(
      400,
    );
    expect((next.mock.calls[0][0] as BadRequestException).message).toBe(
      'Invalid client address.',
    );
  });
  it('rejects conflicting forwarded header formats from trusted peers', () => {
    const request = createRequest('10.0.0.5', {
      forwarded: 'for=203.0.113.10',
      'x-forwarded-for': '203.0.113.10',
    });
    const next = vi.fn();

    createClientIpMiddleware(['10.0.0.0/8'])(
      request,
      {} as ServerResponse,
      next,
    );

    expect(request.clientIp).toBeUndefined();
    expect(next.mock.calls[0][0]).toBeInstanceOf(BadRequestException);
  });

  it('rejects requests without an observed peer address', () => {
    const request = {
      socket: {},
      headers: {},
    } as ClientIpRequest;
    const next = vi.fn();

    createClientIpMiddleware()(request, {} as ServerResponse, next);

    expect(request.clientIp).toBeUndefined();
    expect(next.mock.calls[0][0]).toBeInstanceOf(BadRequestException);
  });
});
