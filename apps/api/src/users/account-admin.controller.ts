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
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { CSRF_COOKIE_NAME } from '../auth/auth-security.middleware.js';
import { SessionService } from '../auth/session.service.js';
import { AccountStatusService } from './account-status.service.js';
import { AccountManagementService } from './account-management.service.js';

const SESSION_COOKIE_NAME = 'ponte_session';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type AccountActionRequest = IncomingMessage;

function readCookie(
  request: AccountActionRequest,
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

@Controller('admin/accounts')
export class AccountAdminController {
  constructor(
    private readonly sessions: SessionService,
    private readonly accountStatus: AccountStatusService,
    private readonly accountManagement: AccountManagementService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async listAdministrators(
    @Query('search') search: string | undefined,
    @Req() request: AccountActionRequest,
  ) {
    const session = await this.requireSession(request);
    return this.accountManagement.listAdministrators(session.userId, search);
  }

  @Get('users')
  @Header('Cache-Control', 'no-store')
  async searchUsers(
    @Query('search') search: string | undefined,
    @Query('role') role: string | undefined,
    @Req() request: AccountActionRequest,
  ) {
    const session = await this.requireSession(request);
    return this.accountManagement.searchUsers(session.userId, {
      search,
      role,
    });
  }

  @Get('audit')
  @Header('Cache-Control', 'no-store')
  async listAudits(
    @Query('targetUserId') targetUserId: string | undefined,
    @Req() request: AccountActionRequest,
  ) {
    const session = await this.requireSession(request);
    return this.accountManagement.listAdministrativeAudits(
      session.userId,
      targetUserId,
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Header('Cache-Control', 'no-store')
  async createAdministrator(
    @Body() body: { fullName?: unknown; email?: unknown; reason?: unknown },
    @Req() request: AccountActionRequest,
  ) {
    const session = await this.requireCsrfSession(request);
    return this.accountManagement.createAdministrator(session.userId, body);
  }

  @Patch(':userId')
  @HttpCode(HttpStatus.OK)
  async updateAdministrator(
    @Param('userId') userId: string,
    @Body() body: { fullName?: unknown; email?: unknown; reason?: unknown },
    @Req() request: AccountActionRequest,
  ) {
    this.validateUserId(userId);
    const session = await this.requireCsrfSession(request);
    return this.accountManagement.updateAdministrator(
      session.userId,
      userId,
      body,
    );
  }

  @Post(':userId/deactivate')
  @HttpCode(HttpStatus.OK)
  async deactivateAdministrator(
    @Param('userId') userId: string,
    @Body() body: { reason?: unknown },
    @Req() request: AccountActionRequest,
  ) {
    const session = await this.requireCsrfSession(request);
    this.validateUserId(userId);
    return this.accountManagement.deactivateAdministrator(
      session.userId,
      userId,
      typeof body?.reason === 'string' ? body.reason : '',
    );
  }

  @Post(':userId/reactivate')
  @HttpCode(HttpStatus.OK)
  async reactivateAdministrator(
    @Param('userId') userId: string,
    @Body() body: { reason?: unknown },
    @Req() request: AccountActionRequest,
  ) {
    const session = await this.requireCsrfSession(request);
    this.validateUserId(userId);
    return this.accountManagement.reactivateAdministrator(
      session.userId,
      userId,
      typeof body?.reason === 'string' ? body.reason : '',
    );
  }

  @Post(':userId/block')
  @HttpCode(HttpStatus.OK)
  async block(
    @Param('userId') userId: string,
    @Body() body: { reason?: unknown },
    @Req() request: AccountActionRequest,
  ) {
    return this.execute('ADMIN_BLOCK', userId, body, request);
  }

  @Post(':userId/unblock')
  @HttpCode(HttpStatus.OK)
  async unblock(
    @Param('userId') userId: string,
    @Body() body: { reason?: unknown },
    @Req() request: AccountActionRequest,
  ) {
    return this.execute('ADMIN_UNBLOCK', userId, body, request);
  }

  private async execute(
    action: 'ADMIN_BLOCK' | 'ADMIN_UNBLOCK',
    userId: string,
    body: { reason?: unknown },
    request: AccountActionRequest,
  ) {
    this.validateUserId(userId);
    if (
      typeof body?.reason !== 'string' ||
      body.reason.trim().length === 0 ||
      body.reason.trim().length > 1_000
    ) {
      throw new BadRequestException(
        'A reason of up to 1000 characters is required.',
      );
    }

    const session = await this.requireCsrfSession(request);

    return action === 'ADMIN_BLOCK'
      ? this.accountStatus.block(session.userId, userId, body.reason)
      : this.accountStatus.unblock(session.userId, userId, body.reason);
  }

  private validateUserId(userId: string): void {
    if (!UUID_PATTERN.test(userId)) {
      throw new BadRequestException('Invalid account identifier.');
    }
  }

  private async requireSession(request: AccountActionRequest) {
    const sessionCookie = readCookie(request, SESSION_COOKIE_NAME);
    if (!sessionCookie) {
      throw new UnauthorizedException('Authentication required.');
    }
    const session = await this.sessions.validateAndTouch(sessionCookie);
    if (!session) throw new UnauthorizedException('Authentication required.');
    return session;
  }

  private async requireCsrfSession(request: AccountActionRequest) {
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
