import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { CSRF_COOKIE_NAME } from '../auth/auth-security.middleware.js';
import { SessionService } from '../auth/session.service.js';
import {
  ServiceRequestService,
  type CreateServiceRequestInput,
  type UploadedServiceRequestAttachment,
} from './service-request.service.js';

const SESSION_COOKIE_NAME = 'ponte_session';

interface BinaryResponse {
  setHeader(name: string, value: string | number): void;
}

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

@Controller('service-requests')
export class ServiceRequestController {
  constructor(
    private readonly sessions: SessionService,
    private readonly requests: ServiceRequestService,
  ) {}

  @Post()
  @UseInterceptors(
    FileFieldsInterceptor([{ name: 'attachments', maxCount: 3 }], {
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 3,
        fields: 7,
        fieldSize: 20_000,
      },
    }),
  )
  async create(
    @Body() body: CreateServiceRequestInput,
    @UploadedFiles()
    files: { attachments?: UploadedServiceRequestAttachment[] } | undefined,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.requests.create(session.userId, body, files?.attachments ?? []);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Query('category') category: string | undefined,
    @Query('mode') mode: string | undefined,
    @Query('city') city: string | undefined,
    @Query('state') state: string | undefined,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request);
    return this.requests.list(session.userId, {
      page,
      pageSize,
      category,
      mode,
      city,
      state,
    });
  }

  @Get(':requestId')
  @Header('Cache-Control', 'no-store')
  async findOne(
    @Param('requestId') requestId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request);
    return this.requests.findOne(session.userId, requestId);
  }

  @Get(':requestId/attachments/:attachmentId')
  @Header('Cache-Control', 'private, no-store')
  async downloadAttachment(
    @Param('requestId') requestId: string,
    @Param('attachmentId') attachmentId: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: BinaryResponse,
  ) {
    const session = await this.requireSession(request);
    const attachment = await this.requests.getAttachment(
      session.userId,
      requestId,
      attachmentId,
    );
    const filename = attachment.originalName.replace(/["\\]/g, '_');
    const asciiFilename = filename.replace(/[^\x20-\x7e]/g, '_');
    response.setHeader('Content-Type', attachment.mimeType);
    response.setHeader('Content-Length', attachment.sizeBytes);
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return Buffer.from(attachment.content);
  }

  @Post(':requestId/cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Param('requestId') requestId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.requests.cancel(session.userId, requestId);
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
