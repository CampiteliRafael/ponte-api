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
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
} from '../auth/auth-security.middleware.js';
import { SessionService } from '../auth/session.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProviderProfileService } from './provider-profile.service.js';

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

@Controller('providers')
export class ProviderProfileController {
  constructor(
    private readonly sessions: SessionService,
    private readonly profiles: ProviderProfileService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Query('category') category: string | undefined,
    @Query('mode') mode: string | undefined,
    @Query('city') city: string | undefined,
    @Query('state') state: string | undefined,
    @Query('name') name: string | undefined,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request);
    await this.requireRole(session.userId, 'CLIENT');
    return this.profiles.listPublic({
      page,
      pageSize,
      category,
      mode,
      city,
      state,
      name,
    });
  }

  @Get('me')
  @Header('Cache-Control', 'private, no-store')
  async mine(@Req() request: IncomingMessage) {
    const session = await this.requireSession(request);
    await this.requireRole(session.userId, 'PROVIDER');
    return this.profiles.findMine(session.userId);
  }

  @Patch('me')
  async update(@Body() body: unknown, @Req() request: IncomingMessage) {
    const session = await this.requireSession(request, true);
    await this.requireRole(session.userId, 'PROVIDER');
    return this.profiles.update(session.userId, body);
  }

  @Post('me/deactivate')
  @HttpCode(HttpStatus.OK)
  async deactivate(@Req() request: IncomingMessage) {
    const session = await this.requireSession(request, true);
    await this.requireRole(session.userId, 'PROVIDER');
    return this.profiles.setActive(session.userId, false);
  }

  @Post('me/activate')
  @HttpCode(HttpStatus.OK)
  async activate(@Req() request: IncomingMessage) {
    const session = await this.requireSession(request, true);
    await this.requireRole(session.userId, 'PROVIDER');
    return this.profiles.setActive(session.userId, true);
  }

  @Get(':profileId')
  @Header('Cache-Control', 'private, no-store')
  async findPublic(
    @Param('profileId') profileId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request);
    await this.requireRole(session.userId, 'CLIENT');
    return this.profiles.findPublic(profileId);
  }

  private async requireRole(userId: string, role: 'CLIENT' | 'PROVIDER') {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, status: true },
    });
    if (!user || user.role !== role || user.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'This operation is not available for this account.',
      );
    }
  }

  private async requireSession(request: IncomingMessage, requireCsrf = false) {
    const cookie = readCookie(request, SESSION_COOKIE_NAME);
    if (!cookie) throw new UnauthorizedException('Authentication required.');
    const session = await this.sessions.validateAndTouch(cookie);
    if (!session) throw new UnauthorizedException('Authentication required.');
    if (requireCsrf) {
      const csrfCookie = readCookie(request, CSRF_COOKIE_NAME);
      const header = request.headers[CSRF_HEADER_NAME];
      const token = typeof header === 'string' ? header : undefined;
      if (
        !csrfCookie ||
        !token ||
        csrfCookie !== token ||
        !(await this.sessions.verifyCsrfToken(session.id, token))
      ) {
        throw new ForbiddenException('CSRF validation failed.');
      }
    }
    return session;
  }
}
