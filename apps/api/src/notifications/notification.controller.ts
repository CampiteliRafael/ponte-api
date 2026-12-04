import {
  BadRequestException,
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
import { NotificationService } from './notification.service.js';

const SESSION_COOKIE_NAME = 'ponte_session';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

function parsePositiveQuery(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value)) {
    throw new BadRequestException(
      'Pagination values must be positive integers.',
    );
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new BadRequestException(
      'Pagination values must be positive integers.',
    );
  }
  return parsed;
}

@Controller()
export class NotificationController {
  constructor(
    private readonly sessions: SessionService,
    private readonly notifications: NotificationService,
  ) {}

  @Get('notifications')
  @Header('Cache-Control', 'no-store')
  async listMine(
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request);
    const parsedPage = parsePositiveQuery(page, 1);
    const parsedPageSize = parsePositiveQuery(pageSize, 20);
    if (parsedPageSize > 100) {
      throw new BadRequestException('Page size cannot exceed 100.');
    }
    return this.notifications.listMine(
      session.userId,
      parsedPage,
      parsedPageSize,
    );
  }

  @Get('notifications/unread-count')
  @Header('Cache-Control', 'no-store')
  async unreadCount(@Req() request: IncomingMessage) {
    const session = await this.requireSession(request);
    return {
      unreadCount: await this.notifications.unreadCount(session.userId),
    };
  }

  @Patch('notifications/:notificationId/read')
  @HttpCode(HttpStatus.OK)
  async markRead(
    @Param('notificationId') notificationId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    if (!UUID_PATTERN.test(notificationId)) {
      throw new BadRequestException('Invalid notification identifier.');
    }
    return this.notifications.markRead(session.userId, notificationId);
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.OK)
  async markAllRead(@Req() request: IncomingMessage) {
    const session = await this.requireSession(request, true);
    return this.notifications.markAllRead(session.userId);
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
