import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { CSRF_COOKIE_NAME } from '../auth/auth-security.middleware.js';
import { SessionService } from '../auth/session.service.js';
import { ContractService } from './contract.service.js';

const SESSION_COOKIE_NAME = 'ponte_session';

function readCookie(request: IncomingMessage, name: string): string | null {
  const raw = request.headers.cookie;
  if (!raw) return null;
  const header = Array.isArray(raw) ? raw.join(';') : raw;
  let value: string | null = null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    if (value !== null) return null;
    value = part.slice(separator + 1).trim();
  }
  return value;
}

@Controller()
export class ContractController {
  constructor(
    private readonly sessions: SessionService,
    private readonly contracts: ContractService,
  ) {}

  @Get('contracts/mine')
  @Header('Cache-Control', 'no-store')
  async listMine(@Req() request: IncomingMessage) {
    const session = await this.requireSession(request);
    return this.contracts.listMine(session.userId);
  }

  @Post('contracts/:contractId/service-completed')
  @HttpCode(HttpStatus.OK)
  async completeService(
    @Param('contractId') contractId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.contracts.completeService(session.userId, contractId);
  }

  private async requireSession(request: IncomingMessage, requireCsrf = false) {
    const cookie = readCookie(request, SESSION_COOKIE_NAME);
    if (!cookie) throw new UnauthorizedException('Authentication required.');
    const session = await this.sessions.validateAndTouch(cookie);
    if (!session) throw new UnauthorizedException('Authentication required.');
    if (requireCsrf) {
      const csrfCookie = readCookie(request, CSRF_COOKIE_NAME);
      const header = request.headers['x-csrf-token'];
      const csrfHeader = typeof header === 'string' ? header : undefined;
      if (
        !csrfCookie ||
        !csrfHeader ||
        csrfCookie !== csrfHeader ||
        !(await this.sessions.verifyCsrfToken(session.id, csrfHeader))
      ) {
        throw new ForbiddenException('CSRF validation failed.');
      }
    }
    return session;
  }
}
