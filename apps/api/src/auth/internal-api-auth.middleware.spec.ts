import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { createInternalApiAuthMiddleware } from './internal-api-auth.middleware.js';

describe('internal API authentication middleware', () => {
  const secret = 'a'.repeat(48);

  it('accepts the configured internal credential', () => {
    const next = vi.fn();
    createInternalApiAuthMiddleware(secret)(
      { headers: { 'x-internal-api-key': secret } } as never,
      {} as never,
      next,
    );
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });

  it.each([undefined, ['duplicate-one', 'duplicate-two'], 'incorrect-secret'])(
    'rejects missing, duplicated or invalid credentials',
    (header) => {
      const next = vi.fn();
      createInternalApiAuthMiddleware(secret)(
        {
          headers: {
            'x-internal-api-key': header,
          },
        } as never,
        {} as never,
        next,
      );
      expect(next).toHaveBeenCalledOnce();
      expect(next.mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenException);
    },
  );

  it('rejects an invalid server-side secret during initialization', () => {
    expect(() => createInternalApiAuthMiddleware('short')).toThrow(TypeError);
  });
});
