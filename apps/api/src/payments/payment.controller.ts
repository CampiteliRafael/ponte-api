import {
  Body,
  Controller,
  ForbiddenException,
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
import { PaymentService } from './payment.service.js';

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
export class PaymentController {
  constructor(
    private readonly sessions: SessionService,
    private readonly payments: PaymentService,
  ) {}

  @Post('contracts/:contractId/payments/:stage/attempts')
  @HttpCode(HttpStatus.CREATED)
  async createAttempt(
    @Param('contractId') contractId: string,
    @Param('stage') stage: string,
    @Body() body: Record<string, unknown>,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.payments.createAttempt(
      session.userId,
      contractId,
      stage,
      body?.method,
    );
  }

  @Post('payments/:paymentId/attempts/:attemptId/simulate-approval')
  @HttpCode(HttpStatus.OK)
  async simulateApproval(
    @Param('paymentId') paymentId: string,
    @Param('attemptId') attemptId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.payments.simulateAction(
      session.userId,
      paymentId,
      attemptId,
      'approve',
    );
  }

  @Post('payments/:paymentId/attempts/:attemptId/simulate-decline')
  @HttpCode(HttpStatus.OK)
  async simulateDecline(
    @Param('paymentId') paymentId: string,
    @Param('attemptId') attemptId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.payments.simulateAction(
      session.userId,
      paymentId,
      attemptId,
      'decline',
    );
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
