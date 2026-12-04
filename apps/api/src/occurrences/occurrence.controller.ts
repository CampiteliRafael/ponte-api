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
  Res,
  UnauthorizedException,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import type { IncomingMessage } from 'node:http';
import { CSRF_COOKIE_NAME } from '../auth/auth-security.middleware.js';
import { SessionService } from '../auth/session.service.js';
import {
  OccurrenceService,
  type UploadedOccurrenceAttachment,
} from './occurrence.service.js';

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

@Controller()
export class OccurrenceController {
  constructor(
    private readonly sessions: SessionService,
    private readonly occurrences: OccurrenceService,
  ) {}

  @Get('occurrences/mine')
  @Header('Cache-Control', 'no-store')
  async listMine(@Req() request: IncomingMessage) {
    const session = await this.requireSession(request);
    return this.occurrences.listMine(session.userId);
  }

  @Post('occurrences')
  @UseInterceptors(
    FileFieldsInterceptor([{ name: 'attachments', maxCount: 3 }], {
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 3,
        fields: 4,
        fieldSize: 20_000,
      },
    }),
  )
  async open(
    @Body()
    body: { contractId?: unknown; reason?: unknown; description?: unknown },
    @UploadedFiles()
    files: { attachments?: UploadedOccurrenceAttachment[] } | undefined,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.open(
      session.userId,
      String(body.contractId ?? ''),
      body.reason,
      body.description,
      files?.attachments ?? [],
    );
  }

  @Get('occurrences/:occurrenceId')
  @Header('Cache-Control', 'no-store')
  async findMine(
    @Param('occurrenceId') occurrenceId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request);
    return this.occurrences.findMine(session.userId, occurrenceId);
  }

  @Get('occurrences/:occurrenceId/attachments/:attachmentId')
  @Header('Cache-Control', 'private, no-store')
  async downloadAttachment(
    @Param('occurrenceId') occurrenceId: string,
    @Param('attachmentId') attachmentId: string,
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: BinaryResponse,
  ) {
    const session = await this.requireSession(request);
    const attachment = await this.occurrences.getAttachment(
      session.userId,
      occurrenceId,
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

  @Post('occurrences/:occurrenceId/messages')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileFieldsInterceptor([{ name: 'attachments', maxCount: 3 }], {
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 3,
        fields: 2,
        fieldSize: 20_000,
      },
    }),
  )
  async addMessage(
    @Param('occurrenceId') occurrenceId: string,
    @Body() body: { body?: unknown },
    @UploadedFiles()
    files: { attachments?: UploadedOccurrenceAttachment[] } | undefined,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.addMessage(
      session.userId,
      occurrenceId,
      body.body,
      files?.attachments ?? [],
    );
  }

  @Post('occurrences/:occurrenceId/review')
  @HttpCode(HttpStatus.OK)
  async requestReview(
    @Param('occurrenceId') occurrenceId: string,
    @Body() body: { justification?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.requestReview(
      session.userId,
      occurrenceId,
      body.justification,
    );
  }

  @Post('contracts/:contractId/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelUnilaterally(
    @Param('contractId') contractId: string,
    @Body() body: { reason?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.requestUnilateralCancellation(
      session.userId,
      contractId,
      body.reason,
    );
  }

  @Post('contracts/:contractId/cancellations')
  @HttpCode(HttpStatus.CREATED)
  async requestConsensualCancellation(
    @Param('contractId') contractId: string,
    @Body()
    body: { reason?: unknown; terms?: unknown; refundCents?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.requestConsensualCancellation(
      session.userId,
      contractId,
      body,
    );
  }

  @Post('contracts/:contractId/cancellations/:cancellationId/respond')
  @HttpCode(HttpStatus.OK)
  async respondToCancellation(
    @Param('contractId') contractId: string,
    @Param('cancellationId') cancellationId: string,
    @Body() body: { accept?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    if (typeof body.accept !== 'boolean') {
      throw new BadRequestException('Cancellation response must be a boolean.');
    }
    return this.occurrences.respondToConsensualCancellation(
      session.userId,
      contractId,
      cancellationId,
      body.accept,
    );
  }

  @Get('admin/occurrences')
  @Header('Cache-Control', 'no-store')
  async listAdmin(
    @Query('status') status: string | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('participantId') participantId: string | undefined,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request);
    return this.occurrences.listAdmin(session.userId, {
      status,
      from,
      to,
      participantId,
    });
  }

  @Get('admin/occurrence-administrators')
  @Header('Cache-Control', 'no-store')
  async listAssignableAdmins(@Req() request: IncomingMessage) {
    const session = await this.requireSession(request);
    return this.occurrences.listAssignableAdmins(session.userId);
  }

  @Patch('admin/occurrences/:occurrenceId/assignment')
  async assign(
    @Param('occurrenceId') occurrenceId: string,
    @Body() body: { adminId?: string; reason?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.assign(
      session.userId,
      occurrenceId,
      String(body.adminId ?? ''),
      body.reason,
    );
  }

  @Post('admin/occurrences/:occurrenceId/start')
  @HttpCode(HttpStatus.OK)
  async startAnalysis(
    @Param('occurrenceId') occurrenceId: string,
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.startAnalysis(session.userId, occurrenceId);
  }

  @Post('admin/occurrences/:occurrenceId/extend')
  @HttpCode(HttpStatus.OK)
  async extendAnalysis(
    @Param('occurrenceId') occurrenceId: string,
    @Body() body: { days?: unknown; reason?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.extendAnalysis(
      session.userId,
      occurrenceId,
      body.days,
      body.reason,
    );
  }

  @Post('admin/occurrences/:occurrenceId/decision')
  @HttpCode(HttpStatus.OK)
  async decide(
    @Param('occurrenceId') occurrenceId: string,
    @Body()
    body: {
      kind?: unknown;
      result?: unknown;
      findingAgainst?: unknown;
      justification?: unknown;
    },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.decide(session.userId, occurrenceId, body);
  }

  @Post('admin/occurrences/:occurrenceId/clarifications')
  @HttpCode(HttpStatus.CREATED)
  async requestClarification(
    @Param('occurrenceId') occurrenceId: string,
    @Body()
    body: { targetUserId?: string; body?: unknown; responseDueAt?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.requestClarification(
      session.userId,
      occurrenceId,
      String(body.targetUserId ?? ''),
      body.body,
      body.responseDueAt,
    );
  }

  @Post('admin/occurrences/:occurrenceId/reopen')
  @HttpCode(HttpStatus.OK)
  async reopen(
    @Param('occurrenceId') occurrenceId: string,
    @Body() body: { reason?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.reopen(session.userId, occurrenceId, body.reason);
  }

  @Post('admin/occurrences/:occurrenceId/close')
  @HttpCode(HttpStatus.OK)
  async closeReopened(
    @Param('occurrenceId') occurrenceId: string,
    @Body() body: { reason?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.closeReopened(
      session.userId,
      occurrenceId,
      body.reason,
    );
  }

  @Post('admin/occurrences/:occurrenceId/moderation')
  @HttpCode(HttpStatus.OK)
  async moderate(
    @Param('occurrenceId') occurrenceId: string,
    @Body()
    body: { contentId?: string; contentType?: string; reason?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    if (body.contentType !== 'message' && body.contentType !== 'attachment') {
      throw new BadRequestException('Invalid content type.');
    }
    return this.occurrences.moderate(
      session.userId,
      occurrenceId,
      String(body.contentId ?? ''),
      body.contentType,
      body.reason,
    );
  }

  @Post('admin/occurrences/:occurrenceId/duplicate')
  @HttpCode(HttpStatus.OK)
  async resolveDuplicate(
    @Param('occurrenceId') occurrenceId: string,
    @Body()
    body: {
      duplicateOfId?: string | null;
      outcome?: string;
      reason?: unknown;
    },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    if (body.outcome !== 'LINKED' && body.outcome !== 'REJECTED') {
      throw new BadRequestException('Invalid duplicate outcome.');
    }
    return this.occurrences.resolveDuplicate(
      session.userId,
      occurrenceId,
      body.duplicateOfId ?? null,
      body.outcome,
      body.reason,
    );
  }

  @Post('admin/occurrences/:occurrenceId/recusal')
  @HttpCode(HttpStatus.CREATED)
  async declareRecusal(
    @Param('occurrenceId') occurrenceId: string,
    @Body() body: { reason?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    return this.occurrences.declareRecusal(
      session.userId,
      occurrenceId,
      body.reason,
    );
  }

  @Post('admin/occurrences/:occurrenceId/recusal/:adminId/resolve')
  @HttpCode(HttpStatus.OK)
  async resolveRecusal(
    @Param('occurrenceId') occurrenceId: string,
    @Param('adminId') adminId: string,
    @Body() body: { approved?: unknown; reason?: unknown },
    @Req() request: IncomingMessage,
  ) {
    const session = await this.requireSession(request, true);
    if (typeof body.approved !== 'boolean') {
      throw new BadRequestException('Recusal decision must be a boolean.');
    }
    return this.occurrences.resolveRecusal(
      session.userId,
      occurrenceId,
      adminId,
      body.approved,
      body.reason,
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
