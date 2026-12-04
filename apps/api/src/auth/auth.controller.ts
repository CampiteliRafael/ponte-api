import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type {
  ServiceCategory,
  ServiceMode,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { Argon2AdmissionUnavailableError } from './argon2-admission.service.js';
import { CSRF_COOKIE_NAME } from './auth-security.middleware.js';
import { SessionService } from './session.service.js';
import { UserProfileService } from '../users/user-profile.service.js';

const SESSION_COOKIE_NAME = 'ponte_session';

type AuthRequest = IncomingMessage & {
  clientIp?: string;
  protocol?: string;
};

type AuthResponse = ServerResponse & {
  cookie(
    name: string,
    value: string,
    options: {
      httpOnly: boolean;
      secure: boolean;
      sameSite: 'lax';
      path: string;
      maxAge?: number;
    },
  ): void;
  clearCookie(
    name: string,
    options: {
      httpOnly: boolean;
      secure: boolean;
      sameSite: 'lax';
      path: string;
    },
  ): void;
};

function readCookie(request: AuthRequest, name: string): string | null {
  const rawHeader = request.headers.cookie;
  if (!rawHeader) return null;
  const header = Array.isArray(rawHeader) ? rawHeader.join(';') : rawHeader;
  let cookieValue: string | null = null;
  for (const item of header.split(';')) {
    const separator = item.indexOf('=');
    if (separator < 0 || item.slice(0, separator).trim() !== name) continue;
    if (cookieValue !== null) return null;
    cookieValue = item.slice(separator + 1).trim();
  }
  return cookieValue;
}

function cookieOptions(request: AuthRequest, httpOnly: boolean) {
  return {
    httpOnly,
    secure:
      process.env.NODE_ENV === 'production' || request.protocol === 'https',
    sameSite: 'lax' as const,
    path: '/',
  };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
    private readonly userProfiles: UserProfileService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() body: Record<string, unknown>) {
    if (!body || typeof body !== 'object') {
      throw new BadRequestException('Invalid registration data.');
    }

    if (
      typeof body.email !== 'string' ||
      body.email.trim().length === 0 ||
      body.email.length > 320 ||
      typeof body.password !== 'string' ||
      body.password.length === 0 ||
      body.password.length > 1_024
    ) {
      throw new BadRequestException('Invalid registration data.');
    }

    const common = {
      fullName: body.fullName as string,
      email: body.email,
      password: body.password,
      phone: body.phone as string | null | undefined,
    };

    try {
      if (body.role === 'CLIENT') {
        const result = await this.userProfiles.createClient(common);
        return { user: result.user, profile: result.clientProfile };
      }

      if (body.role === 'PROVIDER') {
        const categories = [
          'TECHNOLOGY',
          'HOME_REPAIRS',
          'CLEANING_MAINTENANCE',
          'DESIGN_COMMUNICATION',
          'LESSONS_CONSULTING',
          'OTHER',
        ];
        const modes = ['IN_PERSON', 'REMOTE'];
        if (
          body.serviceCategories !== undefined &&
          (!Array.isArray(body.serviceCategories) ||
            body.serviceCategories.some(
              (category) => !categories.includes(category as string),
            ))
        ) {
          throw new BadRequestException('Invalid service categories.');
        }
        if (
          body.serviceModes !== undefined &&
          (!Array.isArray(body.serviceModes) ||
            body.serviceModes.some((mode) => !modes.includes(mode as string)))
        ) {
          throw new BadRequestException('Invalid service modes.');
        }

        const result = await this.userProfiles.createProvider({
          ...common,
          professionalName: body.professionalName as string,
          servicesDescription: body.servicesDescription as string,
          city: body.city as string | null | undefined,
          state: body.state as string | null | undefined,
          serviceCategories: body.serviceCategories as
            ServiceCategory[] | undefined,
          serviceModes: body.serviceModes as ServiceMode[],
        });
        return { user: result.user, profile: result.providerProfile };
      }

      throw new BadRequestException(
        'Choose CLIENT or PROVIDER as account role.',
      );
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ConflictException
      ) {
        throw error;
      }
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this email already exists.',
        );
      }
      if (error instanceof TypeError) {
        throw new BadRequestException('Invalid registration data.');
      }
      if (error instanceof Argon2AdmissionUnavailableError) {
        throw new ServiceUnavailableException(
          'Registration is temporarily unavailable.',
        );
      }
      throw new ServiceUnavailableException(
        'Registration is temporarily unavailable.',
      );
    }
  }

  @Get('csrf')
  async issueCsrfToken(
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: AuthResponse,
  ) {
    const sessionCookie = readCookie(request, SESSION_COOKIE_NAME);
    const activeSession = sessionCookie
      ? await this.sessions.validateAndTouch(sessionCookie)
      : null;
    const existingCsrfToken = readCookie(request, CSRF_COOKIE_NAME);
    let csrfToken: string;
    if (activeSession) {
      if (
        existingCsrfToken &&
        (await this.sessions.verifyCsrfToken(
          activeSession.id,
          existingCsrfToken,
        ))
      ) {
        csrfToken = existingCsrfToken;
      } else {
        csrfToken = await this.sessions.rotateCsrfToken(activeSession.id);
      }
    } else {
      csrfToken = existingCsrfToken ?? randomBytes(32).toString('base64url');
    }

    if (activeSession && sessionCookie) {
      this.setSessionCookie(
        request,
        response,
        sessionCookie,
        activeSession.idleExpiresAt,
      );
    }
    response.cookie(CSRF_COOKIE_NAME, csrfToken, {
      ...cookieOptions(request, false),
      maxAge: 24 * 60 * 60_000,
    });
    return { csrfToken };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: { email?: unknown; password?: unknown },
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: AuthResponse,
  ) {
    const abortController = new AbortController();
    const onClose = () => {
      if (!response.writableEnded) abortController.abort();
    };
    response.once('close', onClose);
    try {
      const result = await this.auth.login(
        { email: body?.email as string, password: body?.password as string },
        request.clientIp ?? '',
        abortController.signal,
      );
      response.cookie(SESSION_COOKIE_NAME, result.session.cookieValue, {
        ...cookieOptions(request, true),
        maxAge: result.session.idleExpiresAt.getTime() - Date.now(),
      });
      response.cookie(CSRF_COOKIE_NAME, result.session.csrfToken, {
        ...cookieOptions(request, false),
        maxAge: 24 * 60 * 60_000,
      });
      return { user: result.user };
    } finally {
      response.removeListener('close', onClose);
    }
  }

  @Get('me')
  async currentUser(
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: AuthResponse,
  ) {
    const sessionCookie = readCookie(request, SESSION_COOKIE_NAME);
    if (!sessionCookie) {
      throw new UnauthorizedException('Authentication required.');
    }
    const session = await this.sessions.validateAndTouch(sessionCookie);
    if (!session) throw new UnauthorizedException('Authentication required.');

    const user = await this.prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        emailVerifiedAt: true,
        role: true,
      },
    });
    if (!user) throw new UnauthorizedException('Authentication required.');

    this.setSessionCookie(
      request,
      response,
      sessionCookie,
      session.idleExpiresAt,
    );
    return { user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: AuthResponse,
  ) {
    const session = await this.requireSession(request, true);
    const csrfToken = request.headers['x-csrf-token'];
    const token = Array.isArray(csrfToken) ? csrfToken[0] : csrfToken;
    if (!token || !(await this.sessions.verifyCsrfToken(session.id, token))) {
      throw new ForbiddenException('CSRF validation failed.');
    }
    await this.sessions.logout(session.id);
    this.clearCookies(request, response);
    return { success: true };
  }

  @Post('password/initial')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async changeInitialPassword(
    @Body() body: { currentPassword?: unknown; newPassword?: unknown },
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: AuthResponse,
  ) {
    const sessionCookie = readCookie(request, SESSION_COOKIE_NAME);
    if (!sessionCookie) {
      throw new UnauthorizedException('Authentication required.');
    }
    const session = await this.sessions.validateAndTouch(
      sessionCookie,
      new Date(),
      true,
    );
    if (!session) throw new UnauthorizedException('Authentication required.');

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

    await this.auth.changeInitialPassword(
      session.userId,
      body?.currentPassword,
      body?.newPassword,
    );
    this.clearCookies(request, response);
    return { success: true };
  }

  @Post('sessions/close-others')
  @HttpCode(HttpStatus.OK)
  async closeOtherSessions(
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: AuthResponse,
  ) {
    const session = await this.requireSession(request);
    const csrfToken = request.headers['x-csrf-token'];
    const token = Array.isArray(csrfToken) ? csrfToken[0] : csrfToken;
    if (!token || !(await this.sessions.verifyCsrfToken(session.id, token))) {
      throw new ForbiddenException('CSRF validation failed.');
    }
    const closedCount = await this.sessions.closeOtherSessions(
      session.userId,
      session.id,
    );
    const sessionCookie = readCookie(request, SESSION_COOKIE_NAME);
    if (sessionCookie) {
      this.setSessionCookie(
        request,
        response,
        sessionCookie,
        session.idleExpiresAt,
      );
    }
    return { closedCount };
  }

  private async requireSession(
    request: AuthRequest,
    allowPasswordChange = false,
  ) {
    const sessionCookie = readCookie(request, SESSION_COOKIE_NAME);
    if (!sessionCookie) {
      throw new UnauthorizedException('Authentication required.');
    }
    const session = await this.sessions.validateAndTouch(
      sessionCookie,
      new Date(),
      allowPasswordChange,
    );
    if (!session) throw new UnauthorizedException('Authentication required.');
    return session;
  }

  private setSessionCookie(
    request: AuthRequest,
    response: AuthResponse,
    sessionCookie: string,
    idleExpiresAt: Date,
  ): void {
    response.cookie(SESSION_COOKIE_NAME, sessionCookie, {
      ...cookieOptions(request, true),
      maxAge: Math.max(0, idleExpiresAt.getTime() - Date.now()),
    });
  }

  private clearCookies(request: AuthRequest, response: AuthResponse): void {
    response.clearCookie(SESSION_COOKIE_NAME, cookieOptions(request, true));
    response.clearCookie(CSRF_COOKIE_NAME, cookieOptions(request, false));
  }
}
