import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ServiceCategory,
  ServiceMode,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const CATEGORIES = new Set<ServiceCategory>([
  'TECHNOLOGY',
  'HOME_REPAIRS',
  'CLEANING_MAINTENANCE',
  'DESIGN_COMMUNICATION',
  'LESSONS_CONSULTING',
  'OTHER',
]);
const MODES = new Set<ServiceMode>(['IN_PERSON', 'REMOTE']);
const REQUEST_TTL_MS = 7 * 24 * 60 * 60_000;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface UploadedServiceRequestAttachment {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Uint8Array;
}

export interface CreateServiceRequestInput {
  title: string;
  description: string;
  category: ServiceCategory;
  mode: ServiceMode;
  city?: string | null;
  state?: string | null;
  desiredExecutionAt: string;
}

function requiredText(value: unknown, field: string, max: number): string {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.trim().length > max
  ) {
    throw new BadRequestException(`${field} is invalid.`);
  }

  return value.trim();
}

function optionalText(
  value: unknown,
  field: string,
  max: number,
): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  return requiredText(value, field, max);
}

function parseAttachments(files: UploadedServiceRequestAttachment[]) {
  if (files.length > 3) {
    throw new BadRequestException('A maximum of three attachments is allowed.');
  }

  const allowedTypes = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
  ]);

  return files.map((file) => {
    if (
      !file ||
      !(file.buffer instanceof Uint8Array) ||
      file.size <= 0 ||
      file.size > 5 * 1024 * 1024 ||
      file.buffer.byteLength !== file.size ||
      !allowedTypes.has(file.mimetype)
    ) {
      throw new BadRequestException('Attachment type or size is not allowed.');
    }

    const bytes = file.buffer;
    const isJpeg =
      file.mimetype === 'image/jpeg' &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff;
    const isPng =
      file.mimetype === 'image/png' &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a;
    const isWebp =
      file.mimetype === 'image/webp' &&
      new TextDecoder().decode(bytes.subarray(0, 4)) === 'RIFF' &&
      new TextDecoder().decode(bytes.subarray(8, 12)) === 'WEBP';
    const isPdf =
      file.mimetype === 'application/pdf' &&
      new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-';

    if (!isJpeg && !isPng && !isWebp && !isPdf) {
      throw new BadRequestException(
        'Attachment content does not match its file type.',
      );
    }

    const originalName = file.originalname
      .split(/[\\/]/)
      .pop()
      ?.replace(/[^\p{L}\p{N}._ -]/gu, '_')
      .trim()
      .slice(0, 255);
    if (!originalName) {
      throw new BadRequestException('Attachment filename is invalid.');
    }

    const content = new Uint8Array(bytes.byteLength);
    content.set(bytes);

    return {
      originalName,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      content,
    };
  });
}

function parseInput(input: CreateServiceRequestInput) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('Invalid service request data.');
  }

  const allowed = new Set([
    'title',
    'description',
    'category',
    'mode',
    'city',
    'state',
    'desiredExecutionAt',
  ]);
  if (Object.keys(input).some((key) => !allowed.has(key))) {
    throw new BadRequestException('Unexpected service request field.');
  }

  const title = requiredText(input.title, 'Title', 120);
  const description = requiredText(input.description, 'Description', 5_000);
  if (!CATEGORIES.has(input.category)) {
    throw new BadRequestException('Invalid service category.');
  }
  if (!MODES.has(input.mode)) {
    throw new BadRequestException('Invalid service mode.');
  }

  const city = optionalText(input.city, 'City', 120);
  const state = optionalText(input.state, 'State', 80);
  if (input.mode === 'IN_PERSON' && (!city || !state)) {
    throw new BadRequestException(
      'City and state are required for in-person services.',
    );
  }

  if (typeof input.desiredExecutionAt !== 'string') {
    throw new BadRequestException('Desired execution date is required.');
  }
  const desiredExecutionAt = new Date(input.desiredExecutionAt);
  if (!Number.isFinite(desiredExecutionAt.getTime())) {
    throw new BadRequestException('Desired execution date is invalid.');
  }

  return {
    title,
    description,
    category: input.category,
    mode: input.mode,
    city,
    state,
    desiredExecutionAt,
  };
}

@Injectable()
export class ServiceRequestService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    clientId: string,
    input: CreateServiceRequestInput,
    files: UploadedServiceRequestAttachment[] = [],
    now = new Date(),
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: clientId },
      select: { role: true, status: true },
    });
    if (!user || user.status !== 'ACTIVE' || user.role !== 'CLIENT') {
      throw new ForbiddenException(
        'Only active clients can create service requests.',
      );
    }

    const parsed = parseInput(input);
    const attachments = parseAttachments(files);
    return this.prisma.serviceRequest.create({
      data: {
        clientId,
        ...parsed,
        status: 'OPEN',
        publishedAt: now,
        expiresAt: new Date(now.getTime() + REQUEST_TTL_MS),
        ...(attachments.length > 0
          ? { attachments: { create: attachments } }
          : {}),
      },
      select: this.requestSelection,
    });
  }

  async list(
    userId: string,
    query: {
      page?: string;
      pageSize?: string;
      category?: string;
      mode?: string;
      city?: string;
      state?: string;
    },
  ) {
    await this.expireDueRequests();
    const user = await this.requireActiveUser(userId);
    const page = this.parsePositiveInteger(query.page, 1, 100_000, 'page');
    const pageSize = this.parsePositiveInteger(
      query.pageSize,
      20,
      100,
      'pageSize',
    );

    if (query.category && !CATEGORIES.has(query.category as ServiceCategory)) {
      throw new BadRequestException('Invalid category filter.');
    }
    if (query.mode && !MODES.has(query.mode as ServiceMode)) {
      throw new BadRequestException('Invalid mode filter.');
    }

    const where =
      user.role === 'CLIENT'
        ? { clientId: userId }
        : user.role === 'PROVIDER'
          ? {
              status: 'OPEN' as const,
              ...(query.category
                ? { category: query.category as ServiceCategory }
                : {}),
              ...(query.mode ? { mode: query.mode as ServiceMode } : {}),
              ...(query.city
                ? {
                    city: {
                      equals: query.city.trim(),
                      mode: 'insensitive' as const,
                    },
                  }
                : {}),
              ...(query.state
                ? {
                    state: {
                      equals: query.state.trim(),
                      mode: 'insensitive' as const,
                    },
                  }
                : {}),
            }
          : null;

    if (!where) {
      throw new ForbiddenException('Marketplace access denied.');
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.serviceRequest.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: this.requestSelection,
      }),
      this.prisma.serviceRequest.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async findOne(userId: string, requestId: string) {
    if (!UUID_PATTERN.test(requestId)) {
      throw new BadRequestException('Invalid service request identifier.');
    }

    await this.expireDueRequests();
    const user = await this.requireActiveUser(userId);
    const item = await this.prisma.serviceRequest.findUnique({
      where: { id: requestId },
      select: { ...this.requestSelection, clientId: true },
    });
    if (!item) {
      throw new NotFoundException('Service request not found.');
    }

    const { clientId: ownerId, ...publicItem } = item;
    if (user.role === 'CLIENT' && ownerId !== userId) {
      throw new NotFoundException('Service request not found.');
    }
    if (user.role === 'PROVIDER' && item.status !== 'OPEN') {
      throw new NotFoundException('Service request not found.');
    }
    if (user.role !== 'CLIENT' && user.role !== 'PROVIDER') {
      throw new ForbiddenException('Marketplace access denied.');
    }

    return publicItem;
  }

  async cancel(clientId: string, requestId: string, now = new Date()) {
    if (!UUID_PATTERN.test(requestId)) {
      throw new BadRequestException('Invalid service request identifier.');
    }

    await this.expireDueRequests(now);
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "service_requests"
        WHERE "id" = ${requestId}::uuid
        FOR UPDATE
      `;

      const item = await transaction.serviceRequest.findUnique({
        where: { id: requestId },
        select: {
          id: true,
          clientId: true,
          status: true,
          expiresAt: true,
        },
      });
      if (!item || item.clientId !== clientId) {
        throw new NotFoundException('Service request not found.');
      }
      if (item.status !== 'OPEN') {
        throw new ConflictException(
          'Only open service requests can be cancelled.',
        );
      }
      if (item.expiresAt <= now) {
        throw new ConflictException('The service request has expired.');
      }

      const cancelled = await transaction.serviceRequest.update({
        where: { id: requestId },
        data: { status: 'CANCELLED', cancelledAt: now },
        select: this.requestSelection,
      });
      await transaction.proposal.updateMany({
        where: { serviceRequestId: requestId, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
      return cancelled;
    });
  }

  async getAttachment(userId: string, requestId: string, attachmentId: string) {
    if (!UUID_PATTERN.test(requestId) || !UUID_PATTERN.test(attachmentId)) {
      throw new BadRequestException('Invalid attachment identifier.');
    }

    await this.expireDueRequests();
    const user = await this.requireActiveUser(userId);
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: requestId },
      select: {
        clientId: true,
        status: true,
        contracts: {
          where: { providerId: userId, status: { not: 'CANCELLED' } },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (!request) throw new NotFoundException('Service request not found.');

    const isOwner = user.role === 'CLIENT' && request.clientId === userId;
    const isContractedProvider =
      request.status === 'CONTRACTED' && request.contracts.length > 0;
    const isAvailableProvider =
      user.role === 'PROVIDER' &&
      (request.status === 'OPEN' || isContractedProvider);
    if (!isOwner && !isAvailableProvider) {
      throw new NotFoundException('Service request not found.');
    }

    const attachment = await this.prisma.serviceRequestAttachment.findFirst({
      where: { id: attachmentId, serviceRequestId: requestId },
      select: {
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        content: true,
      },
    });
    if (!attachment) throw new NotFoundException('Attachment not found.');
    return attachment;
  }

  async expireDueRequests(now = new Date()) {
    return this.prisma.$transaction(async (transaction) => {
      const expiredRequests = await transaction.$queryRaw<
        Array<{ id: string }>
      >`
        SELECT "id"
        FROM "service_requests"
        WHERE "status" = 'OPEN'::"ServiceRequestStatus"
          AND "expires_at" <= ${now}
        ORDER BY "expires_at", "id"
        FOR UPDATE SKIP LOCKED
      `;
      const requestIds = expiredRequests.map((request) => request.id);
      if (requestIds.length === 0) return { count: 0 };

      const updated = await transaction.serviceRequest.updateMany({
        where: { id: { in: requestIds }, status: 'OPEN' },
        data: { status: 'EXPIRED' },
      });
      if (updated.count > 0) {
        await transaction.proposal.updateMany({
          where: {
            serviceRequestId: { in: requestIds },
            status: 'PENDING',
          },
          data: { status: 'EXPIRED' },
        });
      }
      return updated;
    });
  }

  private async requireActiveUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, status: true },
    });
    if (!user || user.status !== 'ACTIVE') {
      throw new ForbiddenException('Marketplace access denied.');
    }

    return user;
  }

  private parsePositiveInteger(
    value: string | undefined,
    fallback: number,
    max: number,
    field: string,
  ) {
    if (value === undefined) return fallback;
    if (!/^\d+$/.test(value)) {
      throw new BadRequestException(`Invalid ${field}.`);
    }

    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
      throw new BadRequestException(`Invalid ${field}.`);
    }

    return parsed;
  }

  private readonly requestSelection = {
    id: true,
    title: true,
    description: true,
    category: true,
    mode: true,
    city: true,
    state: true,
    desiredExecutionAt: true,
    status: true,
    publishedAt: true,
    expiresAt: true,
    cancelledAt: true,
    createdAt: true,
    updatedAt: true,
    attachments: {
      select: {
        id: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
    },
  } as const;
}
