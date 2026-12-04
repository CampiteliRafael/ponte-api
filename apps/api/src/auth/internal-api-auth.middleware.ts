import { createHash, timingSafeEqual } from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';

const INTERNAL_API_HEADER = 'x-internal-api-key';

export function createInternalApiAuthMiddleware(secret: string) {
  if (typeof secret !== 'string' || secret.length < 32) {
    throw new TypeError(
      'API_INTERNAL_SHARED_SECRET must contain at least 32 characters.',
    );
  }

  const expectedDigest = createHash('sha256').update(secret).digest();

  return (
    request: IncomingMessage,
    _response: ServerResponse,
    next: (error?: Error) => void,
  ): void => {
    const provided = request.headers[INTERNAL_API_HEADER];
    if (typeof provided !== 'string') {
      next(new ForbiddenException('Internal API authentication required.'));
      return;
    }

    const providedDigest = createHash('sha256').update(provided).digest();
    if (!timingSafeEqual(expectedDigest, providedDigest)) {
      next(new ForbiddenException('Internal API authentication required.'));
      return;
    }

    next();
  };
}
