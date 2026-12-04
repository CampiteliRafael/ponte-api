import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { CSRF_COOKIE_NAME } from '../auth/auth-security.middleware.js';
import { SessionService } from '../auth/session.service.js';
import { ProposalService, type ProposalInput } from './proposal.service.js';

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
export class ProposalController {
  constructor(
    private readonly sessions: SessionService,
    private readonly proposals: ProposalService,
  ) {}

  @Post('service-requests/:requestId/proposals')
  async create(
    @Param('requestId') requestId: string,
    @Body() body: ProposalInput,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.proposals.create(session.userId, requestId, body);
  }

  @Get('service-requests/:requestId/proposals')
  @Header('Cache-Control', 'no-store')
  async listForRequest(
    @Param('requestId') requestId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request);
    return this.proposals.listForRequest(session.userId, requestId);
  }

  @Get('proposals/mine')
  @Header('Cache-Control', 'no-store')
  async listMine(@Req() request: IncomingMessage) {
    const session = await this.requireSession(request);
    return this.proposals.listMine(session.userId);
  }

  @Patch('proposals/:proposalId')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('proposalId') proposalId: string,
    @Body() body: ProposalInput,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.proposals.update(session.userId, proposalId, body);
  }

  @Post('proposals/:proposalId/withdraw')
  @HttpCode(HttpStatus.OK)
  async withdraw(
    @Param('proposalId') proposalId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.proposals.withdraw(session.userId, proposalId);
  }

  @Post('proposals/:proposalId/reject')
  @HttpCode(HttpStatus.OK)
  async reject(
    @Param('proposalId') proposalId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.proposals.reject(session.userId, proposalId);
  }

  @Post('proposals/:proposalId/accept')
  @HttpCode(HttpStatus.OK)
  async accept(
    @Param('proposalId') proposalId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.proposals.accept(session.userId, proposalId);
  }

  private async requireSession(request: IncomingMessage, requireCsrf = false) {
    const cookie = readCookie(request, SESSION_COOKIE_NAME);
    if (!cookie) {
      throw new UnauthorizedException('Authentication required.');
    }

    const session = await this.sessions.validateAndTouch(cookie);
    if (!session) {
      throw new UnauthorizedException('Authentication required.');
    }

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
