import { BadRequestException } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolveClientIp, type ForwardedIpHeaders } from './client-ip.js';

declare module 'node:http' {
  interface IncomingMessage {
    clientIp?: string;
  }
}

export interface ClientIpRequest extends IncomingMessage {
  clientIp?: string;
}

export function createClientIpMiddleware(trustedProxyCidrs: string[] = []) {
  return (
    request: ClientIpRequest,
    _response: ServerResponse,
    next: (error?: Error) => void,
  ): void => {
    let clientIp: string;

    try {
      const remoteAddress = request.socket.remoteAddress;
      if (!remoteAddress) {
        throw new TypeError('The connection peer address is unavailable.');
      }

      const headers: ForwardedIpHeaders = {
        ...(request.headers.forwarded !== undefined
          ? {
              forwarded: Array.isArray(request.headers.forwarded)
                ? request.headers.forwarded.join(',')
                : request.headers.forwarded,
            }
          : {}),
        ...(request.headers['x-forwarded-for'] !== undefined
          ? {
              xForwardedFor: Array.isArray(request.headers['x-forwarded-for'])
                ? request.headers['x-forwarded-for'].join(',')
                : request.headers['x-forwarded-for'],
            }
          : {}),
      };

      clientIp = resolveClientIp(remoteAddress, headers, trustedProxyCidrs);
    } catch {
      next(new BadRequestException('Invalid client address.'));
      return;
    }

    request.clientIp = clientIp;
    next();
  };
}
