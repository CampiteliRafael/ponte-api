import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { SessionService } from '../auth/session.service.js';
import { AccountStatusService } from './account-status.service.js';

const SESSION_COOKIE_NAME = 'ponte_session';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readSessionCookie(request: IncomingMessage): string | null {
  const raw = request.headers.cookie;
  if (!raw) return null;
  const header = Array.isArray(raw) ? raw.join(';') : raw;
  let value: string | null = null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (
      separator < 0 ||
      part.slice(0, separator).trim() !== SESSION_COOKIE_NAME
    ) {
      continue;
    }
    if (value !== null) return null;
    value = part.slice(separator + 1).trim();
  }
  return value;
}

@Controller('admin/security')
export class SecurityAlertController {
  constructor(
    private readonly sessions: SessionService,
    private readonly accountStatus: AccountStatusService,
  ) {}

  @Get('alerts')
  @Header('Cache-Control', 'no-store')
  async listAlerts(
    @Query('limit') limitQuery: string | undefined,
    @Query('cursor') cursor: string | undefined,
    @Query('priority') priority: string | undefined,
    @Req() request: IncomingMessage,
  ) {
    const limit =
      limitQuery === undefined
        ? 50
        : typeof limitQuery === 'string' && /^\d+$/.test(limitQuery)
          ? Number(limitQuery)
          : Number.NaN;
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('Limit must be an integer from 1 to 100.');
    }
    if (
      cursor !== undefined &&
      (typeof cursor !== 'string' || !UUID_PATTERN.test(cursor))
    ) {
      throw new BadRequestException('Invalid security alert cursor.');
    }
    if (
      priority !== undefined &&
      (typeof priority !== 'string' ||
        (priority !== 'STANDARD' && priority !== 'HIGH'))
    ) {
      throw new BadRequestException('Invalid security alert priority.');
    }

    const sessionCookie = readSessionCookie(request);
    if (!sessionCookie) {
      throw new UnauthorizedException('Authentication required.');
    }
    const session = await this.sessions.validateAndTouch(sessionCookie);
    if (!session) throw new UnauthorizedException('Authentication required.');

    return this.accountStatus.listSecurityAlerts(session.userId, {
      limit,
      ...(cursor ? { cursor } : {}),
      ...(priority ? { priority } : {}),
    });
  }
}
