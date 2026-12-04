import {
  BadRequestException,
  Body,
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
import { AuthService } from '../auth/auth.service.js';
import { SessionService } from '../auth/session.service.js';
import { AccountManagementService } from './account-management.service.js';

const SESSION_COOKIE_NAME = 'ponte_session';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type AccountReviewRequest = IncomingMessage;

function readCookie(
  request: AccountReviewRequest,
  name: string,
): string | null {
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
export class AccountBlockReviewController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly accountManagement: AccountManagementService,
  ) {}

  @Post('account/block-review')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async requestReview(
    @Body() body: { email?: unknown; password?: unknown; reason?: unknown },
    @Req() request: AccountReviewRequest & { clientIp?: string },
  ) {
    const userId = await this.auth.verifyBlockedAccountCredentials(
      { email: body?.email, password: body?.password },
      request.clientIp ?? '',
    );
    if (!userId) return { submitted: true };
    return this.accountManagement.requestBlockReview(userId, body?.reason);
  }

  @Post('account/block-review/status')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  checkStatus(@Body() body: { token?: unknown }) {
    return this.accountManagement.getBlockReviewStatus(body?.token);
  }

  @Get('admin/accounts/block-reviews')
  @Header('Cache-Control', 'no-store')
  async listPending(@Req() request: AccountReviewRequest) {
    const session = await this.requireSession(request);
    return this.accountManagement.listBlockReviews(session.userId);
  }

  @Post('admin/accounts/block-reviews/:reviewId/decision')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async decide(
    @Param('reviewId') reviewId: string,
    @Body() body: { decision?: unknown; reason?: unknown },
    @Req() request: AccountReviewRequest,
  ) {
    if (!UUID_PATTERN.test(reviewId)) {
      throw new BadRequestException('Invalid review request identifier.');
    }
    if (
      body?.decision !== 'MAINTAIN_BLOCK' &&
      body?.decision !== 'MODIFY_BLOCK' &&
      body?.decision !== 'REVOKE_BLOCK'
    ) {
      throw new BadRequestException('A valid review decision is required.');
    }
    if (typeof body.reason !== 'string') {
      throw new BadRequestException('A review reason is required.');
    }
    const session = await this.requireCsrfSession(request);
    return this.accountManagement.decideBlockReview(
      session.userId,
      reviewId,
      body.decision,
      body.reason,
    );
  }

  private async requireSession(request: AccountReviewRequest) {
    const sessionCookie = readCookie(request, SESSION_COOKIE_NAME);
    if (!sessionCookie) {
      throw new UnauthorizedException('Authentication required.');
    }
    const session = await this.sessions.validateAndTouch(sessionCookie);
    if (!session) throw new UnauthorizedException('Authentication required.');
    return session;
  }

  private async requireCsrfSession(request: AccountReviewRequest) {
    const session = await this.requireSession(request);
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
    return session;
  }
}
