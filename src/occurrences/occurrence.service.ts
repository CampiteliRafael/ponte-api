import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  OccurrenceDecisionResult,
  OccurrenceFindingParty,
  OccurrenceMessageKind,
  OccurrenceReminderKind,
  OccurrenceStatus,
  Prisma,
} from '../generated/prisma/client.js';
import { NotificationService } from '../notifications/notification.service.js';
import { PaymentGatewayService } from '../payments/payment-gateway.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RESPONSE_WINDOW_MS = 48 * 60 * 60_000;
const REMINDER_ADVANCE_MS = 24 * 60 * 60_000;
const ADMIN_ANALYSIS_WINDOW_MS = 5 * 24 * 60 * 60_000;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const DECISION_RESULTS = new Set<OccurrenceDecisionResult>([
  'PROCEDENT',
  'PARTIALLY_PROCEDENT',
  'UNFOUNDED',
  'INCONCLUSIVE',
]);
const FINDING_PARTIES = new Set<OccurrenceFindingParty>([
  'CLIENT',
  'PROVIDER',
  'NONE',
]);

export interface UploadedOccurrenceAttachment {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Uint8Array;
}

interface OccurrenceActor {
  id: string;
  role: 'CLIENT' | 'PROVIDER' | 'ADMIN' | 'SUPER_ADMIN';
}

function requiredText(value: unknown, field: string, maximum: number) {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.trim().length > maximum
  ) {
    throw new BadRequestException(`${field} is invalid.`);
  }
  return value.trim();
}

function assertUuid(value: string, field: string) {
  if (!UUID_PATTERN.test(value)) {
    throw new BadRequestException(`Invalid ${field} identifier.`);
  }
}

function parseAttachments(files: UploadedOccurrenceAttachment[]) {
  if (files.length > 3) {
    throw new BadRequestException(
      'A maximum of three evidence files is allowed.',
    );
  }
  const parsed = files.map((file) => {
    if (
      !file ||
      !(file.buffer instanceof Uint8Array) ||
      file.size <= 0 ||
      file.size > MAX_FILE_SIZE ||
      file.buffer.byteLength !== file.size ||
      !ALLOWED_MIME_TYPES.has(file.mimetype)
    ) {
      throw new BadRequestException('Evidence type or size is not allowed.');
    }

    const bytes = file.buffer;
    const text = (start: number, end: number) =>
      new TextDecoder().decode(bytes.subarray(start, end));
    const valid =
      (file.mimetype === 'image/jpeg' &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff) ||
      (file.mimetype === 'image/png' &&
        bytes[0] === 0x89 &&
        text(1, 4) === 'PNG' &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a) ||
      (file.mimetype === 'image/webp' &&
        text(0, 4) === 'RIFF' &&
        text(8, 12) === 'WEBP') ||
      (file.mimetype === 'application/pdf' && text(0, 5) === '%PDF-');
    if (!valid) {
      throw new BadRequestException(
        'Evidence content does not match its file type.',
      );
    }
    const originalName = file.originalname
      .split(/[\\/]/)
      .pop()
      ?.replace(/[^\p{L}\p{N}._ -]/gu, '_')
      .trim()
      .slice(0, 255);
    if (!originalName) {
      throw new BadRequestException('Evidence filename is invalid.');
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
  if (
    parsed.reduce((total, file) => total + file.sizeBytes, 0) >
    15 * 1024 * 1024
  ) {
    throw new BadRequestException('Evidence exceeds the total size limit.');
  }
  return parsed;
}

@Injectable()
export class OccurrenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly gateway: PaymentGatewayService,
  ) {}

  async listMine(userId: string) {
    const user = await this.requireActiveUser(userId);
    if (user.role !== 'CLIENT' && user.role !== 'PROVIDER') {
      throw new ForbiddenException('Participant access required.');
    }
    return this.prisma.occurrence.findMany({
      where: {
        contract:
          user.role === 'CLIENT'
            ? { clientId: userId }
            : { providerId: userId },
      },
      orderBy: [{ openedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        contractId: true,
        reason: true,
        status: true,
        openedAt: true,
        partyResponseDueAt: true,
        decidedAt: true,
        closedAt: true,
        contract: {
          select: {
            serviceRequest: { select: { title: true } },
            client: { select: { fullName: true } },
            provider: { select: { fullName: true } },
          },
        },
        _count: { select: { messages: true, attachments: true } },
      },
    });
  }

  async requestUnilateralCancellation(
    actorId: string,
    contractId: string,
    reasonInput: unknown,
    now = new Date(),
  ) {
    assertUuid(contractId, 'contract');
    const actor = await this.requireActiveUser(actorId);
    if (actor.role !== 'CLIENT' && actor.role !== 'PROVIDER') {
      throw new ForbiddenException(
        'Only contract participants can cancel a contract.',
      );
    }
    const reason = requiredText(reasonInput, 'Cancellation reason', 1_000);
    const cancellation = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "contracts" WHERE "id" = ${contractId}::uuid FOR UPDATE
        `;
      const contract = await transaction.contract.findUnique({
        where: { id: contractId },
        include: {
          payments: {
            where: { status: 'PAID' },
            include: {
              attempts: {
                where: { status: 'PAID' },
                orderBy: { attemptNumber: 'desc' },
                take: 1,
              },
            },
            orderBy: { stage: 'asc' },
          },
        },
      });
      if (
        !contract ||
        (contract.clientId !== actorId && contract.providerId !== actorId)
      ) {
        throw new NotFoundException('Contract not found.');
      }
      if (contract.status === 'CANCELLED') {
        throw new ConflictException('This contract is already cancelled.');
      }
      const staleProposals = await transaction.contractCancellation.findMany({
        where: { contractId, status: 'PENDING_OTHER_PARTY' },
        select: { id: true, initiatedById: true },
      });
      if (staleProposals.length > 0) {
        await transaction.contractCancellation.updateMany({
          where: {
            id: { in: staleProposals.map((proposal) => proposal.id) },
            status: 'PENDING_OTHER_PARTY',
          },
          data: { status: 'CANCELLED' },
        });
        for (const proposal of staleProposals) {
          await this.notifications.createInTransaction(transaction, {
            userId: proposal.initiatedById,
            type: 'CANCELLATION_REQUESTED',
            title: 'Proposta de cancelamento substituída',
            message:
              'A contratação foi encerrada por desistência unilateral antes da confirmação do acordo.',
            resourceType: 'CONTRACT',
            resourceId: contractId,
            eventKey: `cancellation-invalidated:${proposal.id}:${proposal.initiatedById}`,
            createdAt: now,
          });
        }
      }
      const kind =
        actorId === contract.clientId
          ? 'CLIENT_DESISTENCE'
          : 'PROVIDER_DESISTENCE';
      const refundCents =
        kind === 'PROVIDER_DESISTENCE'
          ? contract.payments.reduce(
              (sum, payment) => sum + payment.amountCents,
              0,
            )
          : 0;
      const created = await transaction.contractCancellation.create({
        data: {
          contractId,
          initiatedById: actorId,
          kind,
          status: 'EFFECTIVE',
          reason,
          refundCents,
          terms:
            kind === 'CLIENT_DESISTENCE'
              ? 'Client unilateral desistence: initial payment is retained.'
              : 'Provider unilateral desistence: full refund of amounts paid requested.',
          requestedAt: now,
          confirmedAt: now,
          cancelledAt: now,
        },
      });
      await transaction.contract.update({
        where: { id: contractId },
        data: { status: 'CANCELLED' },
      });
      if (refundCents > 0) {
        await this.createRefundRecords(
          transaction,
          created.id,
          contract.payments,
          refundCents,
        );
      }
      await this.notifyCancellation(
        transaction,
        contract.clientId === actorId ? contract.providerId : contract.clientId,
        contractId,
        created.id,
        'Contratação cancelada',
        kind === 'CLIENT_DESISTENCE'
          ? 'O cliente solicitou o cancelamento unilateral. O pagamento inicial será retido conforme a política aprovada.'
          : 'O prestador solicitou o cancelamento unilateral. Foi solicitado o reembolso integral dos valores pagos.',
        now,
      );
      const activeOccurrences = await transaction.occurrence.findMany({
        where: { contractId, status: { not: 'CLOSED' } },
        select: { id: true },
      });
      for (const occurrence of activeOccurrences) {
        await transaction.occurrenceAuditEvent.create({
          data: {
            occurrenceId: occurrence.id,
            actorId,
            action: 'CANCELLATION_EFFECTIVE',
            reason,
            metadata: { cancellationId: created.id, kind },
            occurredAt: now,
          },
        });
      }
      return created;
    });
    const refunds = await this.processRefunds(cancellation.id, now);
    return { cancellation, refunds };
  }

  async requestConsensualCancellation(
    actorId: string,
    contractId: string,
    input: { reason?: unknown; terms?: unknown; refundCents?: unknown },
    now = new Date(),
  ) {
    assertUuid(contractId, 'contract');
    const actor = await this.requireActiveUser(actorId);
    if (actor.role !== 'CLIENT' && actor.role !== 'PROVIDER') {
      throw new ForbiddenException(
        'Only contract participants can request cancellation.',
      );
    }
    const reason = requiredText(input.reason, 'Cancellation reason', 1_000);
    const terms = requiredText(input.terms, 'Cancellation terms', 2_000);
    if (
      typeof input.refundCents !== 'number' ||
      !Number.isSafeInteger(input.refundCents) ||
      input.refundCents < 0
    ) {
      throw new BadRequestException(
        'Agreed refund amount must be a non-negative integer in cents.',
      );
    }
    const agreedRefundCents = input.refundCents;
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "contracts" WHERE "id" = ${contractId}::uuid FOR UPDATE
        `;
      const contract = await transaction.contract.findUnique({
        where: { id: contractId },
        include: {
          payments: {
            where: { status: 'PAID' },
            select: { amountCents: true },
          },
        },
      });
      if (
        !contract ||
        (contract.clientId !== actorId && contract.providerId !== actorId)
      ) {
        throw new NotFoundException('Contract not found.');
      }
      if (contract.status === 'CANCELLED') {
        throw new ConflictException('This contract is already cancelled.');
      }
      const pending = await transaction.contractCancellation.findFirst({
        where: { contractId, status: 'PENDING_OTHER_PARTY' },
      });
      if (pending)
        throw new ConflictException(
          'A consensual cancellation is already awaiting confirmation.',
        );
      const paidTotal = contract.payments.reduce(
        (sum, payment) => sum + payment.amountCents,
        0,
      );
      if (agreedRefundCents > paidTotal) {
        throw new BadRequestException(
          'Agreed refund cannot exceed the amounts already paid.',
        );
      }
      const otherPartyId =
        contract.clientId === actorId ? contract.providerId : contract.clientId;
      const cancellation = await transaction.contractCancellation.create({
        data: {
          contractId,
          initiatedById: actorId,
          kind: 'CONSENSUAL',
          status: 'PENDING_OTHER_PARTY',
          reason,
          terms,
          refundCents: agreedRefundCents,
          requestedAt: now,
        },
      });
      await this.notifyCancellation(
        transaction,
        otherPartyId,
        contractId,
        cancellation.id,
        'Acordo de cancelamento aguardando confirmação',
        `A outra parte propôs o encerramento consensual: ${terms}`,
        now,
      );
      return cancellation;
    });
  }

  async respondToConsensualCancellation(
    actorId: string,
    contractId: string,
    cancellationId: string,
    accept: boolean,
    now = new Date(),
  ) {
    assertUuid(contractId, 'contract');
    assertUuid(cancellationId, 'cancellation');
    const actor = await this.requireActiveUser(actorId);
    if (actor.role !== 'CLIENT' && actor.role !== 'PROVIDER') {
      throw new ForbiddenException(
        'Only contract participants can respond to cancellation.',
      );
    }
    const updated = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "contracts" WHERE "id" = ${contractId}::uuid FOR UPDATE
        `;
      const contract = await transaction.contract.findUnique({
        where: { id: contractId },
        include: {
          payments: {
            where: { status: 'PAID' },
            include: {
              attempts: {
                where: { status: 'PAID' },
                orderBy: { attemptNumber: 'desc' },
                take: 1,
              },
            },
            orderBy: { stage: 'asc' },
          },
        },
      });
      const cancellation = await transaction.contractCancellation.findUnique({
        where: { id: cancellationId },
      });
      if (
        !contract ||
        (contract.clientId !== actorId && contract.providerId !== actorId) ||
        !cancellation ||
        cancellation.contractId !== contractId
      ) {
        throw new NotFoundException('Cancellation request not found.');
      }
      if (contract.status === 'CANCELLED') {
        throw new ConflictException('The contract was already cancelled.');
      }
      if (
        cancellation.status !== 'PENDING_OTHER_PARTY' ||
        cancellation.initiatedById === actorId
      ) {
        throw new ConflictException(
          'This cancellation request cannot be answered by this user.',
        );
      }
      const result = await transaction.contractCancellation.update({
        where: { id: cancellationId },
        data: {
          confirmedById: actorId,
          confirmedAt: now,
          status: accept ? 'EFFECTIVE' : 'REJECTED',
          ...(accept ? { cancelledAt: now } : {}),
        },
      });
      if (accept) {
        await transaction.contract.update({
          where: { id: contractId },
          data: { status: 'CANCELLED' },
        });
        if (cancellation.refundCents > 0) {
          await this.createRefundRecords(
            transaction,
            cancellation.id,
            contract.payments,
            cancellation.refundCents,
          );
        }
      }
      await this.notifyCancellation(
        transaction,
        cancellation.initiatedById,
        contractId,
        cancellation.id,
        accept
          ? 'Cancelamento consensual confirmado'
          : 'Cancelamento consensual recusado',
        accept
          ? 'A outra parte confirmou o acordo e a contratação foi cancelada.'
          : 'A outra parte recusou o acordo proposto.',
        now,
      );
      if (accept) {
        const activeOccurrences = await transaction.occurrence.findMany({
          where: { contractId, status: { not: 'CLOSED' } },
          select: { id: true },
        });
        for (const occurrence of activeOccurrences) {
          await transaction.occurrenceAuditEvent.create({
            data: {
              occurrenceId: occurrence.id,
              actorId,
              action: 'CANCELLATION_CONFIRMED',
              reason: cancellation.reason,
              metadata: { cancellationId, kind: 'CONSENSUAL' },
              occurredAt: now,
            },
          });
        }
      }
      return result;
    });
    if (!accept || updated.refundCents === 0)
      return { cancellation: updated, refunds: [] };
    return {
      cancellation: updated,
      refunds: await this.processRefunds(cancellationId, now),
    };
  }

  async processRefunds(cancellationId: string, now = new Date()) {
    assertUuid(cancellationId, 'cancellation');
    const refunds = await this.prisma.contractRefund.findMany({
      where: { cancellationId, status: 'REQUESTED' },
      include: {
        payment: {
          include: {
            attempts: {
              where: { status: 'PAID', gatewayPaymentId: { not: null } },
              orderBy: { attemptNumber: 'desc' },
              take: 1,
            },
          },
        },
      },
    });
    const results = [];
    for (const refund of refunds) {
      const attempt = refund.payment.attempts[0];
      if (!attempt?.gatewayPaymentId) {
        await this.prisma.contractRefund.update({
          where: { id: refund.id },
          data: { status: 'FAILED', gatewayStatus: 'missing_gateway_payment' },
        });
        results.push({ id: refund.id, status: 'FAILED' as const });
        continue;
      }
      const claimed = await this.prisma.contractRefund.updateMany({
        where: { id: refund.id, status: 'REQUESTED' },
        data: {
          status: 'PROCESSING',
          gatewayPaymentId: attempt.gatewayPaymentId,
        },
      });
      if (claimed.count !== 1) continue;
      try {
        const response = await this.gateway.refundPayment(
          attempt.gatewayPaymentId,
        );
        const result = await this.prisma.contractRefund.update({
          where: { id: refund.id },
          data: {
            status: 'STAGING_SIMULATED',
            gatewayStatus: response.status,
            environment: response.environment,
            simulated: response.simulated,
            completedAt: now,
          },
          select: {
            id: true,
            amountCents: true,
            status: true,
            environment: true,
            simulated: true,
          },
        });
        results.push(result);
      } catch (error) {
        await this.prisma.contractRefund.updateMany({
          where: { id: refund.id, status: 'PROCESSING' },
          data: { status: 'FAILED', gatewayStatus: 'gateway_error' },
        });
        throw error;
      }
    }
    return results;
  }
  async findMine(userId: string, occurrenceId: string) {
    assertUuid(occurrenceId, 'occurrence');
    const user = await this.requireActiveUser(userId);
    const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
    const occurrence = await this.prisma.occurrence.findFirst({
      where: {
        id: occurrenceId,
        ...(isAdmin
          ? {}
          : {
              OR: [
                { contract: { clientId: userId } },
                { contract: { providerId: userId } },
              ],
            }),
      },
      include: {
        contract: {
          select: {
            clientId: true,
            providerId: true,
            status: true,
            payments: {
              select: {
                id: true,
                stage: true,
                amountCents: true,
                status: true,
              },
            },
            cancellationRequests: {
              orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
              select: {
                id: true,
                kind: true,
                status: true,
                refundCents: true,
                terms: true,
                refunds: {
                  orderBy: { requestedAt: 'asc' },
                  select: {
                    id: true,
                    paymentId: true,
                    amountCents: true,
                    status: true,
                    environment: true,
                    simulated: true,
                    requestedAt: true,
                    completedAt: true,
                  },
                },
              },
            },
            serviceRequest: { select: { title: true } },
          },
        },
        messages: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          include: {
            author: { select: { id: true, fullName: true, role: true } },
            attachments: {
              orderBy: { createdAt: 'asc' },
              select: {
                id: true,
                originalName: true,
                mimeType: true,
                sizeBytes: true,
                createdAt: true,
                restrictedAt: true,
              },
            },
          },
        },
        attachments: {
          where: { messageId: null },
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
            restrictedAt: true,
          },
        },
        decisions: {
          orderBy: { decidedAt: 'asc' },
          include: { admin: { select: { id: true, fullName: true } } },
        },
        ...(isAdmin
          ? {
              auditEvents: {
                orderBy: { occurredAt: 'asc' as const },
                include: {
                  actor: { select: { id: true, fullName: true, role: true } },
                },
              },
              recusals: {
                orderBy: { createdAt: 'asc' as const },
                include: {
                  admin: { select: { id: true, fullName: true } },
                  resolvedBy: { select: { id: true, fullName: true } },
                },
              },
            }
          : {}),
      },
    });
    if (!occurrence) throw new NotFoundException('Occurrence not found.');
    const messages = occurrence.messages.map((message) => ({
      ...message,
      body:
        message.restrictedAt && !isAdmin
          ? 'This content has been restricted by an administrator.'
          : message.body,
      attachments: message.attachments.map((attachment) => ({
        ...attachment,
        restricted: attachment.restrictedAt !== null,
      })),
    }));
    return {
      ...occurrence,
      messages,
      attachments: occurrence.attachments.map((attachment) => ({
        ...attachment,
        restricted: attachment.restrictedAt !== null,
      })),
    };
  }

  async open(
    actorId: string,
    contractId: string,
    reasonInput: unknown,
    descriptionInput: unknown,
    files: UploadedOccurrenceAttachment[] = [],
    now = new Date(),
  ) {
    assertUuid(contractId, 'contract');
    const actor = await this.requireActiveUser(actorId);
    if (actor.role !== 'CLIENT' && actor.role !== 'PROVIDER') {
      throw new ForbiddenException(
        'Only contract participants can open occurrences.',
      );
    }
    const reason = requiredText(reasonInput, 'Reason', 120);
    const description = requiredText(descriptionInput, 'Description', 5_000);
    const attachments = parseAttachments(files);
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "contracts" WHERE "id" = ${contractId}::uuid FOR UPDATE
      `;
      const contract = await transaction.contract.findUnique({
        where: { id: contractId },
        select: {
          id: true,
          clientId: true,
          providerId: true,
          status: true,
          completedAt: true,
          cancellationRequests: {
            where: { status: 'EFFECTIVE' },
            orderBy: { requestedAt: 'desc' },
            take: 1,
            select: { kind: true },
          },
        },
      });
      if (
        !contract ||
        (contract.clientId !== actorId && contract.providerId !== actorId)
      ) {
        throw new NotFoundException('Contract not found.');
      }
      const unilateralCancellation =
        contract.cancellationRequests[0]?.kind === 'CLIENT_DESISTENCE' ||
        contract.cancellationRequests[0]?.kind === 'PROVIDER_DESISTENCE';
      if (contract.status === 'CANCELLED' && !unilateralCancellation) {
        throw new ConflictException(
          'An occurrence cannot be opened for a cancelled contract.',
        );
      }
      if (
        contract.completedAt &&
        now.getTime() - contract.completedAt.getTime() > 7 * 24 * 60 * 60_000
      ) {
        throw new ConflictException(
          'The occurrence opening period for this completed contract has passed.',
        );
      }
      const otherPartyId =
        actorId === contract.clientId ? contract.providerId : contract.clientId;
      const occurrence = await transaction.occurrence.create({
        data: {
          contractId,
          openedById: actorId,
          reason,
          description,
          partyResponseDueAt: new Date(now.getTime() + RESPONSE_WINDOW_MS),
          auditEvents: {
            create: {
              actorId,
              action: 'OCCURRENCE_OPENED',
              reason,
            },
          },
        },
        select: { id: true, partyResponseDueAt: true },
      });
      const openingMessage = await transaction.occurrenceMessage.create({
        data: {
          occurrenceId: occurrence.id,
          authorId: actorId,
          body: description,
          kind: 'PARTY_MESSAGE',
        },
        select: { id: true },
      });
      if (attachments.length > 0) {
        await transaction.occurrenceAttachment.createMany({
          data: attachments.map((attachment) => ({
            ...attachment,
            occurrenceId: occurrence.id,
            messageId: openingMessage.id,
            authorId: actorId,
          })),
        });
      }
      await this.notifications.createInTransaction(transaction, {
        userId: otherPartyId,
        type: 'OCCURRENCE_OPENED',
        title: 'Nova ocorrência na contratação',
        message:
          'A outra parte registrou uma ocorrência. Consulte os detalhes e apresente sua resposta.',
        resourceType: 'OCCURRENCE',
        resourceId: occurrence.id,
        eventKey: `occurrence-opened:${occurrence.id}:${otherPartyId}`,
        createdAt: now,
      });
      const admins = await transaction.user.findMany({
        where: { status: 'ACTIVE', role: { in: ['ADMIN', 'SUPER_ADMIN'] } },
        select: { id: true },
      });
      for (const admin of admins) {
        await this.notifications.createInTransaction(transaction, {
          userId: admin.id,
          type: 'OCCURRENCE_OPENED',
          title: 'Ocorrência aguardando atribuição',
          message:
            'Uma nova ocorrência foi registrada e precisa ser atribuída por um SUPER_ADMIN.',
          resourceType: 'OCCURRENCE',
          resourceId: occurrence.id,
          eventKey: `occurrence-opened-admin:${occurrence.id}:${admin.id}`,
          createdAt: now,
        });
      }
      return occurrence;
    });
  }

  async addMessage(
    actorId: string,
    occurrenceId: string,
    bodyInput: unknown,
    files: UploadedOccurrenceAttachment[] = [],
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    const actor = await this.requireActiveUser(actorId);
    if (actor.role !== 'CLIENT' && actor.role !== 'PROVIDER') {
      throw new ForbiddenException(
        'Only contract participants can send messages.',
      );
    }
    const body = requiredText(bodyInput, 'Message', 5_000);
    const attachments = parseAttachments(files);
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const occurrence = await transaction.occurrence.findFirst({
        where: {
          id: occurrenceId,
          OR: [
            { contract: { clientId: actorId } },
            { contract: { providerId: actorId } },
          ],
        },
        include: {
          contract: { select: { clientId: true, providerId: true } },
          messages: {
            where: {
              kind: 'CLARIFICATION_REQUEST',
              targetUserId: actorId,
              clarificationReplies: { none: {} },
            },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true },
          },
        },
      });
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      if (occurrence.status === 'CLOSED') {
        throw new ConflictException(
          'Closed occurrences do not accept new messages.',
        );
      }
      const attachmentCount = await transaction.occurrenceAttachment.count({
        where: { occurrenceId },
      });
      const existingBytes = await transaction.occurrenceAttachment.aggregate({
        where: { occurrenceId },
        _sum: { sizeBytes: true },
      });
      const addedBytes = attachments.reduce(
        (sum, file) => sum + file.sizeBytes,
        0,
      );
      if (
        attachmentCount + attachments.length > 3 ||
        (existingBytes._sum.sizeBytes ?? 0) + addedBytes > 15 * 1024 * 1024
      ) {
        throw new ConflictException(
          'An occurrence can contain at most three evidence files totaling 15 MB.',
        );
      }
      const otherPartyId =
        actorId === occurrence.contract.clientId
          ? occurrence.contract.providerId
          : occurrence.contract.clientId;
      const kind: OccurrenceMessageKind =
        occurrence.messages.length > 0
          ? 'CLARIFICATION_RESPONSE'
          : 'PARTY_MESSAGE';
      const message = await transaction.occurrenceMessage.create({
        data: {
          occurrenceId,
          authorId: actorId,
          body,
          kind,
          ...(occurrence.messages[0]
            ? { clarificationRequestId: occurrence.messages[0].id }
            : {}),
        },
        select: { id: true, createdAt: true },
      });
      if (attachments.length > 0) {
        await transaction.occurrenceAttachment.createMany({
          data: attachments.map((attachment) => ({
            ...attachment,
            occurrenceId,
            messageId: message.id,
            authorId: actorId,
          })),
        });
      }
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action: 'MESSAGE_ADDED',
          metadata: {
            messageId: message.id,
            attachmentCount: attachments.length,
          },
        },
      });
      await this.notifications.createInTransaction(transaction, {
        userId: otherPartyId,
        type: 'OCCURRENCE_RESPONSE',
        title: 'Nova mensagem na ocorrência',
        message:
          'A outra parte adicionou uma mensagem ou evidência à ocorrência.',
        resourceType: 'OCCURRENCE',
        resourceId: occurrenceId,
        eventKey: `occurrence-message:${message.id}:${otherPartyId}`,
        createdAt: now,
      });
      if (occurrence.assignedAdminId) {
        await this.notifications.createInTransaction(transaction, {
          userId: occurrence.assignedAdminId,
          type: 'OCCURRENCE_RESPONSE',
          title: 'Nova manifestação na ocorrência atribuída',
          message:
            'Uma parte adicionou mensagem ou evidência à ocorrência sob sua responsabilidade.',
          resourceType: 'OCCURRENCE',
          resourceId: occurrenceId,
          eventKey: `occurrence-message-admin:${message.id}:${occurrence.assignedAdminId}`,
          createdAt: now,
        });
      }
      return message;
    });
  }

  async getAttachment(
    actorId: string,
    occurrenceId: string,
    attachmentId: string,
  ) {
    assertUuid(occurrenceId, 'occurrence');
    assertUuid(attachmentId, 'attachment');
    const user = await this.requireActiveUser(actorId);
    const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
    const attachment = await this.prisma.occurrenceAttachment.findFirst({
      where: {
        id: attachmentId,
        occurrenceId,
        ...(isAdmin
          ? {}
          : {
              restrictedAt: null,
              occurrence: {
                contract: {
                  OR: [{ clientId: actorId }, { providerId: actorId }],
                },
              },
            }),
      },
      select: {
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        content: true,
      },
    });
    if (!attachment) throw new NotFoundException('Evidence file not found.');
    return attachment;
  }

  async listAdmin(
    adminId: string,
    filters: {
      status?: string;
      from?: string;
      to?: string;
      participantId?: string;
    } = {},
  ) {
    await this.requireAdmin(adminId);
    const statuses = new Set<OccurrenceStatus>([
      'OPEN',
      'UNDER_REVIEW',
      'DECISION_ISSUED',
      'REVIEW_PENDING',
      'CLOSED',
    ]);
    if (filters.status && !statuses.has(filters.status as OccurrenceStatus)) {
      throw new BadRequestException('Invalid occurrence status filter.');
    }
    const openedAt: Prisma.DateTimeFilter = {};
    if (filters.from !== undefined) {
      const from = new Date(filters.from);
      if (
        !Number.isFinite(from.getTime()) ||
        (/^\d{4}-\d{2}-\d{2}$/.test(filters.from) &&
          from.toISOString().slice(0, 10) !== filters.from)
      ) {
        throw new BadRequestException('Invalid occurrence start date filter.');
      }
      openedAt.gte = from;
    }
    if (filters.to !== undefined) {
      const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(filters.to)
        ? `${filters.to}T23:59:59.999Z`
        : filters.to;
      const to = new Date(dateValue);
      if (
        !Number.isFinite(to.getTime()) ||
        (/^\d{4}-\d{2}-\d{2}$/.test(filters.to) &&
          to.toISOString().slice(0, 10) !== filters.to)
      ) {
        throw new BadRequestException('Invalid occurrence end date filter.');
      }
      openedAt.lte = to;
    }
    if (
      openedAt.gte instanceof Date &&
      openedAt.lte instanceof Date &&
      openedAt.gte > openedAt.lte
    ) {
      throw new BadRequestException(
        'Occurrence start date must not be after end date.',
      );
    }
    if (filters.participantId !== undefined) {
      assertUuid(filters.participantId, 'participant');
    }
    return this.prisma.occurrence.findMany({
      where: {
        ...(filters.status
          ? { status: filters.status as OccurrenceStatus }
          : {}),
        ...(Object.keys(openedAt).length > 0 ? { openedAt } : {}),
        ...(filters.participantId
          ? {
              contract: {
                OR: [
                  { clientId: filters.participantId },
                  { providerId: filters.participantId },
                ],
              },
            }
          : {}),
      },
      orderBy: [{ openedAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        contractId: true,
        reason: true,
        status: true,
        openedAt: true,
        partyResponseDueAt: true,
        assignedAdminId: true,
        assignedAt: true,
        adminStartDueAt: true,
        analysisDueAt: true,
        reviewDueAt: true,
        contract: {
          select: {
            serviceRequest: { select: { title: true } },
            client: { select: { id: true, fullName: true } },
            provider: { select: { id: true, fullName: true } },
          },
        },
      },
    });
  }

  async listAssignableAdmins(actorId: string) {
    await this.requireSuperAdmin(actorId);
    return this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        role: { in: ['ADMIN', 'SUPER_ADMIN'] },
      },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      select: { id: true, fullName: true, role: true },
    });
  }

  async assign(
    actorId: string,
    occurrenceId: string,
    assigneeId: string,
    reasonInput: unknown,
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    assertUuid(assigneeId, 'administrator');
    await this.requireSuperAdmin(actorId);
    const reason = requiredText(reasonInput, 'Assignment reason', 1_000);
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const [occurrence, assignee, recusal] = await Promise.all([
        transaction.occurrence.findUnique({ where: { id: occurrenceId } }),
        transaction.user.findUnique({
          where: { id: assigneeId },
          select: { role: true, status: true },
        }),
        transaction.occurrenceRecusal.findUnique({
          where: {
            occurrenceId_adminId: { occurrenceId, adminId: assigneeId },
          },
        }),
      ]);
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      if (
        !assignee ||
        assignee.status !== 'ACTIVE' ||
        (assignee.role !== 'ADMIN' && assignee.role !== 'SUPER_ADMIN')
      ) {
        throw new BadRequestException(
          'Assignee must be an active administrator.',
        );
      }
      if (recusal && !recusal.resolvedAt) {
        throw new ConflictException(
          'An administrator with a pending recusal cannot be assigned.',
        );
      }
      if (recusal && recusal.resolution === 'APPROVED') {
        throw new ConflictException(
          'A recused administrator cannot be assigned.',
        );
      }
      const data = await transaction.occurrence.update({
        where: { id: occurrenceId },
        data: {
          assignedAdminId: assigneeId,
          assignedAt: now,
          adminStartDueAt: new Date(now.getTime() + RESPONSE_WINDOW_MS),
          status:
            occurrence.status === 'OPEN' ? 'UNDER_REVIEW' : occurrence.status,
        },
        select: {
          id: true,
          assignedAdminId: true,
          assignedAt: true,
          adminStartDueAt: true,
        },
      });
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action: 'ADMIN_ASSIGNED',
          reason,
          metadata: {
            previousAdminId: occurrence.assignedAdminId,
            assignedAdminId: assigneeId,
          },
          occurredAt: now,
        },
      });
      await this.notifications.createInTransaction(transaction, {
        userId: assigneeId,
        type: 'OCCURRENCE_ADMIN_ASSIGNED',
        title: 'Ocorrência atribuída',
        message: 'Você foi designado como responsável por uma ocorrência.',
        resourceType: 'OCCURRENCE',
        resourceId: occurrenceId,
        eventKey: `occurrence-assigned:${occurrenceId}:${data.assignedAt?.getTime() ?? now.getTime()}`,
        createdAt: now,
      });
      return data;
    });
  }

  async startAnalysis(actorId: string, occurrenceId: string, now = new Date()) {
    assertUuid(occurrenceId, 'occurrence');
    const admin = await this.requireAdmin(actorId);
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const occurrence = await transaction.occurrence.findUnique({
        where: { id: occurrenceId },
        include: {
          recusals: { where: { adminId: actorId } },
        },
      });
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      this.assertCanHandle(
        occurrence.assignedAdminId,
        occurrence.recusals,
        actorId,
      );
      if (
        occurrence.analysisStartedAt ||
        occurrence.status !== 'UNDER_REVIEW'
      ) {
        throw new ConflictException(
          'Occurrence analysis cannot be started in its current state.',
        );
      }
      const analysisDueAt = new Date(now.getTime() + ADMIN_ANALYSIS_WINDOW_MS);
      const updated = await transaction.occurrence.update({
        where: { id: occurrenceId },
        data: { analysisStartedAt: now, analysisDueAt },
        select: { id: true, analysisStartedAt: true, analysisDueAt: true },
      });
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId: admin.id,
          action: 'ANALYSIS_STARTED',
          occurredAt: now,
        },
      });
      return updated;
    });
  }

  async extendAnalysis(
    actorId: string,
    occurrenceId: string,
    daysInput: unknown,
    reasonInput: unknown,
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    const admin = await this.requireAdmin(actorId);
    if (
      typeof daysInput !== 'number' ||
      !Number.isInteger(daysInput) ||
      daysInput < 1 ||
      daysInput > 5
    ) {
      throw new BadRequestException(
        'Analysis extension must be between one and five days.',
      );
    }
    const extensionDays = daysInput;
    const reason = requiredText(reasonInput, 'Extension reason', 1_000);
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const occurrence = await transaction.occurrence.findUnique({
        where: { id: occurrenceId },
        include: { recusals: { where: { adminId: actorId } } },
      });
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      this.assertCanHandle(
        occurrence.assignedAdminId,
        occurrence.recusals,
        actorId,
      );
      if (
        !occurrence.analysisDueAt ||
        occurrence.extensionUsed ||
        occurrence.analysisDueAt <= now ||
        occurrence.status !== 'UNDER_REVIEW'
      ) {
        throw new ConflictException(
          'The analysis deadline cannot be extended.',
        );
      }
      const analysisDueAt = new Date(
        occurrence.analysisDueAt.getTime() + extensionDays * 24 * 60 * 60_000,
      );
      const result = await transaction.occurrence.update({
        where: { id: occurrenceId },
        data: { analysisDueAt, extensionUsed: true, extensionReason: reason },
        select: { id: true, analysisDueAt: true, extensionUsed: true },
      });
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId: admin.id,
          action: 'DEADLINE_EXTENDED',
          reason,
          metadata: {
            days: extensionDays,
            analysisDueAt: analysisDueAt.toISOString(),
          },
          occurredAt: now,
        },
      });
      const participants = await transaction.occurrence.findUniqueOrThrow({
        where: { id: occurrenceId },
        select: { contract: { select: { clientId: true, providerId: true } } },
      });
      for (const userId of [
        participants.contract.clientId,
        participants.contract.providerId,
      ]) {
        await this.notifications.createInTransaction(transaction, {
          userId,
          type: 'OCCURRENCE_REMINDER',
          title: 'Prazo de análise atualizado',
          message:
            'O prazo de análise administrativa foi prorrogado. Consulte a ocorrência.',
          resourceType: 'OCCURRENCE',
          resourceId: occurrenceId,
          eventKey: `occurrence-extension:${occurrenceId}:${userId}`,
          createdAt: now,
        });
      }
      return result;
    });
  }

  async decide(
    actorId: string,
    occurrenceId: string,
    input: {
      kind?: unknown;
      result?: unknown;
      findingAgainst?: unknown;
      justification?: unknown;
    },
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    await this.requireAdmin(actorId);
    if (
      !input ||
      !DECISION_RESULTS.has(input.result as OccurrenceDecisionResult)
    ) {
      throw new BadRequestException('Invalid occurrence decision result.');
    }
    if (!FINDING_PARTIES.has(input.findingAgainst as OccurrenceFindingParty)) {
      throw new BadRequestException('Invalid finding party.');
    }
    if (
      (input.result === 'PROCEDENT' ||
        input.result === 'PARTIALLY_PROCEDENT') &&
      input.findingAgainst === 'NONE'
    ) {
      throw new BadRequestException(
        'A substantiated decision must identify the party responsible.',
      );
    }
    const kind = input.kind === undefined ? 'INITIAL' : input.kind;
    if (kind !== 'INITIAL' && kind !== 'REVIEW') {
      throw new BadRequestException('Invalid decision kind.');
    }
    const justification = requiredText(
      input.justification,
      'Justification',
      5_000,
    );
    const result = await this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const occurrence = await transaction.occurrence.findUnique({
        where: { id: occurrenceId },
        include: {
          decisions: { orderBy: { decidedAt: 'asc' } },
          recusals: { where: { adminId: actorId } },
        },
      });
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      this.assertCanHandle(
        occurrence.assignedAdminId,
        occurrence.recusals,
        actorId,
      );
      if (kind === 'INITIAL') {
        if (
          occurrence.status !== 'UNDER_REVIEW' ||
          !occurrence.analysisStartedAt ||
          occurrence.decisions.some((decision) => decision.kind === 'INITIAL')
        ) {
          throw new ConflictException(
            'An initial decision cannot be recorded in this state.',
          );
        }
      } else {
        const initial = occurrence.decisions.find(
          (decision) => decision.kind === 'INITIAL',
        );
        if (
          occurrence.status !== 'REVIEW_PENDING' ||
          !initial ||
          !occurrence.reviewRequestedAt ||
          occurrence.reviewUsed
        ) {
          throw new ConflictException(
            'A review decision cannot be recorded in this state.',
          );
        }
        if (initial.adminId === actorId) {
          const otherActiveAdmin = await transaction.user.findFirst({
            where: {
              status: 'ACTIVE',
              role: { in: ['ADMIN', 'SUPER_ADMIN'] },
              id: { not: actorId },
            },
            select: { id: true },
          });
          if (otherActiveAdmin) {
            throw new ForbiddenException(
              'A different administrator must conduct the review when one is available.',
            );
          }
        }
      }
      const decision = await transaction.occurrenceDecision.create({
        data: {
          occurrenceId,
          adminId: actorId,
          kind,
          result: input.result as OccurrenceDecisionResult,
          findingAgainst: input.findingAgainst as OccurrenceFindingParty,
          justification,
          decidedAt: now,
        },
      });
      const updated = await transaction.occurrence.update({
        where: { id: occurrenceId },
        data:
          kind === 'INITIAL'
            ? {
                status: 'DECISION_ISSUED',
                decidedAt: now,
                reviewDueAt: new Date(now.getTime() + RESPONSE_WINDOW_MS),
              }
            : { status: 'CLOSED', closedAt: now, reviewUsed: true },
        select: {
          id: true,
          status: true,
          decidedAt: true,
          reviewDueAt: true,
          closedAt: true,
        },
      });
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action: 'DECISION_ISSUED',
          reason: justification,
          metadata: {
            kind,
            result: decision.result,
            findingAgainst: decision.findingAgainst,
          },
          occurredAt: now,
        },
      });
      const { contract } = await transaction.occurrence.findUniqueOrThrow({
        where: { id: occurrenceId },
        select: { contract: { select: { clientId: true, providerId: true } } },
      });
      for (const userId of [contract.clientId, contract.providerId]) {
        await this.notifications.createInTransaction(transaction, {
          userId,
          type: 'OCCURRENCE_DECISION',
          title:
            kind === 'INITIAL'
              ? 'Decisão administrativa publicada'
              : 'Revisão concluída',
          message:
            kind === 'INITIAL'
              ? 'Uma decisão foi registrada. Você tem 48 horas para solicitar uma revisão.'
              : 'A revisão administrativa foi concluída e a ocorrência foi encerrada.',
          resourceType: 'OCCURRENCE',
          resourceId: occurrenceId,
          eventKey: `occurrence-decision:${decision.id}:${userId}`,
          createdAt: now,
        });
      }
      return { decision, occurrence: updated };
    });
    const refundOutcome =
      kind === 'REVIEW' &&
      result.decision.result === 'PROCEDENT' &&
      result.decision.findingAgainst === 'PROVIDER'
        ? await this.applyProviderLiabilityRefund(
            actorId,
            occurrenceId,
            justification,
            now,
          )
        : null;
    return { ...result, refundOutcome };
  }

  async requestReview(
    actorId: string,
    occurrenceId: string,
    justificationInput: unknown,
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    const actor = await this.requireActiveUser(actorId);
    if (actor.role !== 'CLIENT' && actor.role !== 'PROVIDER') {
      throw new ForbiddenException(
        'Only contract participants can request a review.',
      );
    }
    const justification = requiredText(
      justificationInput,
      'Review justification',
      5_000,
    );
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const occurrence = await transaction.occurrence.findFirst({
        where: {
          id: occurrenceId,
          OR: [
            { contract: { clientId: actorId } },
            { contract: { providerId: actorId } },
          ],
        },
        include: { decisions: { where: { kind: 'INITIAL' }, take: 1 } },
      });
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      if (
        occurrence.status !== 'DECISION_ISSUED' ||
        !occurrence.reviewDueAt ||
        occurrence.reviewDueAt < now ||
        occurrence.reviewUsed ||
        occurrence.reviewRequestedAt
      ) {
        throw new ConflictException(
          'A review cannot be requested for this occurrence.',
        );
      }
      const decision = occurrence.decisions[0];
      if (!decision)
        throw new ConflictException('The initial decision is unavailable.');
      const party = actor.role === 'CLIENT' ? 'CLIENT' : 'PROVIDER';
      if (
        decision.findingAgainst !== 'NONE' &&
        decision.findingAgainst !== party
      ) {
        throw new ForbiddenException(
          'Only a party affected by the decision can request a review.',
        );
      }
      const updated = await transaction.occurrence.update({
        where: { id: occurrenceId },
        data: {
          status: 'REVIEW_PENDING',
          reviewRequestedById: actorId,
          reviewRequestedAt: now,
        },
        select: { id: true, status: true, reviewRequestedAt: true },
      });
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action: 'REVIEW_REQUESTED',
          reason: justification,
          occurredAt: now,
        },
      });
      const admins = await transaction.user.findMany({
        where: { status: 'ACTIVE', role: { in: ['ADMIN', 'SUPER_ADMIN'] } },
        select: { id: true },
      });
      for (const admin of admins) {
        await this.notifications.createInTransaction(transaction, {
          userId: admin.id,
          type: 'OCCURRENCE_REVIEW_REQUESTED',
          title: 'Revisão administrativa solicitada',
          message:
            'Uma parte solicitou a revisão de uma decisão. A revisão deve ser atribuída a outro administrador.',
          resourceType: 'OCCURRENCE',
          resourceId: occurrenceId,
          eventKey: `occurrence-review-requested:${occurrenceId}:${admin.id}`,
          createdAt: now,
        });
      }
      return updated;
    });
  }

  async requestClarification(
    actorId: string,
    occurrenceId: string,
    targetUserId: string,
    bodyInput: unknown,
    dueAtInput?: unknown,
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    assertUuid(targetUserId, 'user');
    await this.requireAdmin(actorId);
    const body = requiredText(bodyInput, 'Clarification request', 5_000);
    let responseDueAt: Date | undefined;
    if (dueAtInput !== undefined && dueAtInput !== null && dueAtInput !== '') {
      if (
        typeof dueAtInput !== 'string' ||
        !Number.isFinite(Date.parse(dueAtInput))
      ) {
        throw new BadRequestException('Clarification deadline is invalid.');
      }
      responseDueAt = new Date(dueAtInput);
      if (responseDueAt <= now)
        throw new BadRequestException(
          'Clarification deadline must be in the future.',
        );
    }
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const occurrence = await transaction.occurrence.findUnique({
        where: { id: occurrenceId },
        include: { recusals: { where: { adminId: actorId } } },
      });
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      this.assertCanHandle(
        occurrence.assignedAdminId,
        occurrence.recusals,
        actorId,
      );
      if (occurrence.status === 'CLOSED')
        throw new ConflictException(
          'Closed occurrences do not accept clarifications.',
        );
      const parties = await transaction.contract.findUniqueOrThrow({
        where: { id: occurrence.contractId },
        select: { clientId: true, providerId: true },
      });
      if (
        targetUserId !== parties.clientId &&
        targetUserId !== parties.providerId
      ) {
        throw new BadRequestException(
          'Clarification target must be a contract participant.',
        );
      }
      const message = await transaction.occurrenceMessage.create({
        data: {
          occurrenceId,
          authorId: actorId,
          targetUserId,
          kind: 'CLARIFICATION_REQUEST',
          body,
          responseDueAt,
        },
        select: { id: true, createdAt: true, responseDueAt: true },
      });
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action: 'MESSAGE_ADDED',
          reason: 'Administrative clarification requested.',
          metadata: { messageId: message.id, targetUserId },
          occurredAt: now,
        },
      });
      await this.notifications.createInTransaction(transaction, {
        userId: targetUserId,
        type: 'OCCURRENCE_RESPONSE',
        title: 'Esclarecimento solicitado',
        message:
          'A administração solicitou informações adicionais nesta ocorrência.',
        resourceType: 'OCCURRENCE',
        resourceId: occurrenceId,
        eventKey: `occurrence-clarification:${message.id}:${targetUserId}`,
        createdAt: now,
      });
      return message;
    });
  }

  async reopen(
    actorId: string,
    occurrenceId: string,
    reasonInput: unknown,
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    const actor = await this.requireAdmin(actorId);
    const reason = requiredText(reasonInput, 'Reopening reason', 1_000);
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const occurrence = await transaction.occurrence.findUnique({
        where: { id: occurrenceId },
        include: {
          decisions: { select: { id: true }, take: 1 },
          recusals: { where: { adminId: actorId } },
          contract: { select: { clientId: true, providerId: true } },
        },
      });
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      if (occurrence.status !== 'CLOSED' || occurrence.decisions.length === 0) {
        throw new ConflictException(
          'Only a decided, closed occurrence can be reopened.',
        );
      }
      if (actor.role === 'SUPER_ADMIN') {
        if (
          occurrence.recusals.some(
            (recusal) =>
              !recusal.resolvedAt || recusal.resolution === 'APPROVED',
          )
        ) {
          throw new ForbiddenException(
            'A recused SUPER_ADMIN cannot reopen this occurrence.',
          );
        }
      } else {
        this.assertCanHandle(
          occurrence.assignedAdminId,
          occurrence.recusals,
          actorId,
        );
      }
      const updated = await transaction.occurrence.update({
        where: { id: occurrenceId },
        data: { status: 'UNDER_REVIEW', closedAt: null },
        select: { id: true, status: true },
      });
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action: 'OCCURRENCE_REOPENED',
          reason,
          occurredAt: now,
        },
      });
      for (const userId of [
        occurrence.contract.clientId,
        occurrence.contract.providerId,
      ]) {
        await this.notifications.createInTransaction(transaction, {
          userId,
          type: 'OCCURRENCE_REMINDER',
          title: 'Ocorrência reaberta pela administração',
          message:
            'A ocorrência foi reaberta administrativamente mediante justificativa. Novas mensagens e evidências podem ser adicionadas.',
          resourceType: 'OCCURRENCE',
          resourceId: occurrenceId,
          eventKey: `occurrence-reopened:${occurrenceId}:${now.getTime()}:${userId}`,
          createdAt: now,
        });
      }
      return updated;
    });
  }

  async closeReopened(
    actorId: string,
    occurrenceId: string,
    reasonInput: unknown,
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    const actor = await this.requireAdmin(actorId);
    const reason = requiredText(reasonInput, 'Closure reason', 1_000);
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const occurrence = await transaction.occurrence.findUnique({
        where: { id: occurrenceId },
        include: {
          decisions: { select: { id: true }, take: 1 },
          recusals: { where: { adminId: actorId } },
          contract: { select: { clientId: true, providerId: true } },
        },
      });
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      if (
        occurrence.status !== 'UNDER_REVIEW' ||
        occurrence.decisions.length === 0
      ) {
        throw new ConflictException(
          'Only a reopened occurrence with a decision can be closed this way.',
        );
      }
      if (actor.role === 'SUPER_ADMIN') {
        if (
          occurrence.recusals.some(
            (recusal) =>
              !recusal.resolvedAt || recusal.resolution === 'APPROVED',
          )
        ) {
          throw new ForbiddenException(
            'A recused SUPER_ADMIN cannot close this occurrence.',
          );
        }
      } else {
        this.assertCanHandle(
          occurrence.assignedAdminId,
          occurrence.recusals,
          actorId,
        );
      }
      const updated = await transaction.occurrence.update({
        where: { id: occurrenceId },
        data: { status: 'CLOSED', closedAt: now },
        select: { id: true, status: true, closedAt: true },
      });
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action: 'OCCURRENCE_CLOSED',
          reason,
          occurredAt: now,
        },
      });
      for (const userId of [
        occurrence.contract.clientId,
        occurrence.contract.providerId,
      ]) {
        await this.notifications.createInTransaction(transaction, {
          userId,
          type: 'OCCURRENCE_DECISION',
          title: 'Ocorrência encerrada pela administração',
          message:
            'A ocorrência foi encerrada administrativamente. O histórico e as decisões permanecem disponíveis.',
          resourceType: 'OCCURRENCE',
          resourceId: occurrenceId,
          eventKey: `occurrence-manual-closed:${occurrenceId}:${now.getTime()}:${userId}`,
          createdAt: now,
        });
      }
      return updated;
    });
  }

  async moderate(
    actorId: string,
    occurrenceId: string,
    contentId: string,
    contentType: 'message' | 'attachment',
    reasonInput: unknown,
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    assertUuid(contentId, contentType);
    await this.requireAdmin(actorId);
    const reason = requiredText(reasonInput, 'Moderation reason', 1_000);
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const where = { id: contentId, occurrenceId, restrictedAt: null };
      const changed =
        contentType === 'message'
          ? await transaction.occurrenceMessage.updateMany({
              where,
              data: {
                restrictedAt: now,
                restrictedById: actorId,
                restrictionReason: reason,
              },
            })
          : await transaction.occurrenceAttachment.updateMany({
              where,
              data: {
                restrictedAt: now,
                restrictedById: actorId,
                restrictionReason: reason,
              },
            });
      if (changed.count !== 1)
        throw new NotFoundException('Occurrence content not found.');
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action: 'CONTENT_RESTRICTED',
          reason,
          metadata: { contentId, contentType },
          occurredAt: now,
        },
      });
      return { contentId, contentType, restrictedAt: now };
    });
  }

  async resolveDuplicate(
    actorId: string,
    occurrenceId: string,
    duplicateOfId: string | null,
    outcome: 'LINKED' | 'REJECTED',
    reasonInput: unknown,
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    if (duplicateOfId) assertUuid(duplicateOfId, 'duplicate occurrence');
    const actor = await this.requireAdmin(actorId);
    const reason = requiredText(
      reasonInput,
      'Duplicate assessment reason',
      1_000,
    );
    if (outcome === 'LINKED' && !duplicateOfId) {
      throw new BadRequestException(
        'A linked duplicate requires the original occurrence.',
      );
    }
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const occurrence = await transaction.occurrence.findUnique({
        where: { id: occurrenceId },
      });
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      if (
        actor.role !== 'SUPER_ADMIN' &&
        occurrence.assignedAdminId !== actorId
      ) {
        throw new ForbiddenException(
          'Only the assigned administrator can assess a duplicate occurrence.',
        );
      }
      if (duplicateOfId) {
        const original = await transaction.occurrence.findUnique({
          where: { id: duplicateOfId },
        });
        if (
          !original ||
          original.contractId !== occurrence.contractId ||
          duplicateOfId === occurrenceId
        ) {
          throw new BadRequestException(
            'The linked occurrence must be a distinct occurrence for the same contract.',
          );
        }
      }
      const updated = await transaction.occurrence.update({
        where: { id: occurrenceId },
        data: {
          duplicateOfId: outcome === 'LINKED' ? duplicateOfId : null,
          duplicateOutcome: outcome,
          status: 'CLOSED',
          closedAt: now,
        },
        select: {
          id: true,
          duplicateOfId: true,
          duplicateOutcome: true,
          status: true,
        },
      });
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action:
            outcome === 'LINKED' ? 'DUPLICATE_LINKED' : 'DUPLICATE_REJECTED',
          reason,
          metadata: { duplicateOfId },
          occurredAt: now,
        },
      });
      return updated;
    });
  }

  async declareRecusal(
    actorId: string,
    occurrenceId: string,
    reasonInput: unknown,
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    await this.requireAdmin(actorId);
    const reason = requiredText(
      reasonInput,
      'Conflict-of-interest reason',
      1_000,
    );
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const occurrence = await transaction.occurrence.findUnique({
        where: { id: occurrenceId },
      });
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      const recusal = await transaction.occurrenceRecusal.create({
        data: { occurrenceId, adminId: actorId, reason, createdAt: now },
      });
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action: 'IMPEDIMENT_DECLARED',
          reason,
          occurredAt: now,
        },
      });
      const superAdmins = await transaction.user.findMany({
        where: { status: 'ACTIVE', role: 'SUPER_ADMIN', id: { not: actorId } },
        select: { id: true },
      });
      for (const superAdmin of superAdmins) {
        await this.notifications.createInTransaction(transaction, {
          userId: superAdmin.id,
          type: 'OCCURRENCE_ADMIN_ASSIGNED',
          title: 'Impedimento declarado',
          message: 'Um administrador declarou impedimento e aguarda avaliação.',
          resourceType: 'OCCURRENCE',
          resourceId: occurrenceId,
          eventKey: `occurrence-recusal:${recusal.id}:${superAdmin.id}`,
          createdAt: now,
        });
      }
      return recusal;
    });
  }

  async resolveRecusal(
    actorId: string,
    occurrenceId: string,
    adminId: string,
    approved: boolean,
    reasonInput: unknown,
    now = new Date(),
  ) {
    assertUuid(occurrenceId, 'occurrence');
    assertUuid(adminId, 'administrator');
    await this.requireSuperAdmin(actorId);
    if (adminId === actorId) {
      throw new ForbiddenException(
        'A SUPER_ADMIN cannot resolve their own recusal.',
      );
    }
    const reason = requiredText(reasonInput, 'Resolution reason', 1_000);
    return this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const recusal = await transaction.occurrenceRecusal.findUnique({
        where: { occurrenceId_adminId: { occurrenceId, adminId } },
      });
      if (!recusal || recusal.resolvedAt)
        throw new NotFoundException('Pending recusal not found.');
      const updated = await transaction.occurrenceRecusal.update({
        where: { id: recusal.id },
        data: {
          resolvedById: actorId,
          resolvedAt: now,
          resolution: approved ? 'APPROVED' : 'REJECTED',
        },
      });
      if (approved) {
        await transaction.occurrence.updateMany({
          where: { id: occurrenceId, assignedAdminId: adminId },
          data: {
            assignedAdminId: null,
            assignedAt: null,
            adminStartDueAt: null,
          },
        });
      }
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action: 'IMPEDIMENT_RESOLVED',
          reason,
          metadata: { adminId, approved },
          occurredAt: now,
        },
      });
      return updated;
    });
  }

  async processDeadlines(now = new Date()) {
    const dueReviews = await this.prisma.occurrence.findMany({
      where: {
        status: 'DECISION_ISSUED',
        reviewDueAt: { lte: now },
      },
      select: {
        id: true,
        decisions: {
          where: { kind: 'INITIAL' },
          select: {
            adminId: true,
            result: true,
            findingAgainst: true,
            justification: true,
          },
          take: 1,
        },
      },
    });
    let closed = 0;
    for (const occurrence of dueReviews) {
      const finalized = await this.prisma.$transaction(async (transaction) => {
        await this.lockOccurrence(transaction, occurrence.id);
        const result = await transaction.occurrence.updateMany({
          where: {
            id: occurrence.id,
            status: 'DECISION_ISSUED',
            reviewDueAt: { lte: now },
          },
          data: { status: 'CLOSED', closedAt: now },
        });
        if (result.count !== 1) return false;
        await transaction.occurrenceAuditEvent.create({
          data: {
            occurrenceId: occurrence.id,
            actorKind: 'SYSTEM',
            action: 'OCCURRENCE_CLOSED',
            reason: 'Review period expired without a request.',
            occurredAt: now,
          },
        });
        const participants = await transaction.occurrence.findUniqueOrThrow({
          where: { id: occurrence.id },
          select: {
            contract: { select: { clientId: true, providerId: true } },
          },
        });
        for (const userId of [
          participants.contract.clientId,
          participants.contract.providerId,
        ]) {
          await this.notifications.createInTransaction(transaction, {
            userId,
            type: 'OCCURRENCE_DECISION',
            title: 'Ocorrência encerrada',
            message:
              'O prazo para solicitar revisão terminou sem pedido. A decisão foi encerrada no âmbito da plataforma.',
            resourceType: 'OCCURRENCE',
            resourceId: occurrence.id,
            eventKey: `occurrence-closed:${occurrence.id}:${userId}`,
            createdAt: now,
          });
        }
        return true;
      });
      if (!finalized) continue;
      closed += 1;
      const finalDecision = occurrence.decisions[0];
      if (
        finalDecision?.result === 'PROCEDENT' &&
        finalDecision.findingAgainst === 'PROVIDER'
      ) {
        await this.applyProviderLiabilityRefund(
          finalDecision.adminId,
          occurrence.id,
          finalDecision.justification,
          now,
        );
      }
    }
    const candidates = await this.prisma.occurrence.findMany({
      where: {
        status: {
          in: ['OPEN', 'UNDER_REVIEW', 'DECISION_ISSUED', 'REVIEW_PENDING'],
        },
        OR: [
          {
            partyResponseDueAt: {
              lte: new Date(now.getTime() + REMINDER_ADVANCE_MS),
            },
          },
          {
            adminStartDueAt: {
              lte: new Date(now.getTime() + REMINDER_ADVANCE_MS),
            },
          },
          {
            analysisDueAt: {
              lte: new Date(now.getTime() + REMINDER_ADVANCE_MS),
            },
          },
          {
            reviewDueAt: { lte: new Date(now.getTime() + REMINDER_ADVANCE_MS) },
          },
        ],
      },
      take: 500,
      orderBy: { openedAt: 'asc' },
      select: {
        id: true,
        openedById: true,
        partyResponseDueAt: true,
        assignedAdminId: true,
        adminStartDueAt: true,
        analysisStartedAt: true,
        analysisDueAt: true,
        reviewDueAt: true,
        status: true,
        contract: { select: { clientId: true, providerId: true } },
        messages: {
          where: {
            kind: 'CLARIFICATION_REQUEST',
            responseDueAt: {
              lte: new Date(now.getTime() + RESPONSE_WINDOW_MS),
            },
            clarificationReplies: { none: {} },
          },
          select: { id: true, targetUserId: true, responseDueAt: true },
        },
      },
    });
    const superAdmins = await this.prisma.user.findMany({
      where: { status: 'ACTIVE', role: 'SUPER_ADMIN' },
      select: { id: true },
    });
    let remindersSent = 0;
    for (const occurrence of candidates) {
      const responderId =
        occurrence.openedById === occurrence.contract.clientId
          ? occurrence.contract.providerId
          : occurrence.contract.clientId;
      remindersSent += await this.notifyDeadline(
        occurrence.id,
        responderId,
        'PARTY_RESPONSE_DUE',
        occurrence.partyResponseDueAt,
        'Prazo de resposta próximo',
        'O prazo para responder à ocorrência termina em 24 horas.',
        now,
      );
      if (occurrence.partyResponseDueAt <= now) {
        for (const admin of superAdmins) {
          remindersSent += await this.notifyDeadline(
            occurrence.id,
            admin.id,
            'PARTY_RESPONSE_ESCALATION',
            occurrence.partyResponseDueAt,
            'Prazo de resposta expirado',
            'O prazo de resposta expirou. A ocorrência pode ser analisada com as informações disponíveis; a ausência de resposta não indica culpa.',
            now,
          );
        }
      }

      if (
        occurrence.assignedAdminId &&
        occurrence.adminStartDueAt &&
        occurrence.status === 'UNDER_REVIEW' &&
        !occurrence.analysisStartedAt
      ) {
        remindersSent += await this.notifyDeadline(
          occurrence.id,
          occurrence.assignedAdminId,
          'ADMIN_START_DUE',
          occurrence.adminStartDueAt,
          'Prazo para iniciar a análise próximo',
          'O prazo para iniciar a análise desta ocorrência termina em 24 horas.',
          now,
        );
        if (occurrence.adminStartDueAt <= now) {
          for (const admin of superAdmins) {
            remindersSent += await this.notifyDeadline(
              occurrence.id,
              admin.id,
              'ADMIN_START_ESCALATION',
              occurrence.adminStartDueAt,
              'Análise administrativa atrasada',
              'Uma ocorrência não teve análise iniciada dentro do prazo e requer acompanhamento.',
              now,
            );
          }
        }
      }

      if (
        occurrence.assignedAdminId &&
        occurrence.analysisDueAt &&
        occurrence.status === 'UNDER_REVIEW'
      ) {
        remindersSent += await this.notifyDeadline(
          occurrence.id,
          occurrence.assignedAdminId,
          'ADMIN_DECISION_DUE',
          occurrence.analysisDueAt,
          'Prazo de conclusão próximo',
          'O prazo para concluir a análise desta ocorrência termina em 24 horas.',
          now,
        );
        if (
          occurrence.analysisDueAt <= now &&
          occurrence.status === 'UNDER_REVIEW'
        ) {
          for (const admin of superAdmins) {
            remindersSent += await this.notifyDeadline(
              occurrence.id,
              admin.id,
              'ADMIN_DECISION_ESCALATION',
              occurrence.analysisDueAt,
              'Análise administrativa atrasada',
              'O prazo de análise expirou e requer acompanhamento do SUPER_ADMIN.',
              now,
            );
          }
        }
      }

      if (occurrence.reviewDueAt && occurrence.status === 'DECISION_ISSUED') {
        for (const userId of [
          occurrence.contract.clientId,
          occurrence.contract.providerId,
        ]) {
          remindersSent += await this.notifyDeadline(
            occurrence.id,
            userId,
            'REVIEW_DUE',
            occurrence.reviewDueAt,
            'Prazo para solicitar revisão próximo',
            'O prazo para solicitar uma revisão termina em 24 horas.',
            now,
          );
        }
      }
      for (const message of occurrence.messages) {
        if (!message.targetUserId || !message.responseDueAt) continue;
        remindersSent += await this.notifyDeadline(
          occurrence.id,
          message.targetUserId,
          'CLARIFICATION_RESPONSE_DUE',
          message.responseDueAt,
          'Prazo para esclarecimento próximo',
          'O prazo para responder ao pedido de esclarecimento termina em 24 horas.',
          now,
          `clarification:${message.id}`,
        );
        if (message.responseDueAt <= now && occurrence.assignedAdminId) {
          remindersSent += await this.notifyDeadline(
            occurrence.id,
            occurrence.assignedAdminId,
            'CLARIFICATION_RESPONSE_ESCALATION',
            message.responseDueAt,
            'Prazo de esclarecimento expirado',
            'Uma solicitação de esclarecimento venceu sem resposta e requer acompanhamento.',
            now,
            `clarification:${message.id}`,
          );
        }
      }
    }
    return {
      occurrencesClosed: closed,
      occurrenceRemindersSent: remindersSent,
    };
  }

  private async notifyDeadline(
    occurrenceId: string,
    recipientId: string,
    kind: OccurrenceReminderKind,
    deadlineAt: Date,
    title: string,
    message: string,
    now: Date,
    suffix = '',
  ) {
    const reminderAt = new Date(deadlineAt.getTime());
    const overdue = kind.endsWith('ESCALATION');
    if (
      overdue
        ? deadlineAt > now
        : deadlineAt <= now ||
          deadlineAt.getTime() - now.getTime() > REMINDER_ADVANCE_MS
    ) {
      return 0;
    }
    return this.prisma.$transaction(async (transaction) => {
      const existing = await transaction.occurrenceDeadlineReminder.createMany({
        data: {
          occurrenceId,
          recipientId,
          kind,
          deadlineAt: reminderAt,
          sentAt: now,
        },
        skipDuplicates: true,
      });
      if (existing.count !== 1) return 0;
      await this.notifications.createInTransaction(transaction, {
        userId: recipientId,
        type: 'OCCURRENCE_REMINDER',
        title,
        message,
        resourceType: 'OCCURRENCE',
        resourceId: occurrenceId,
        eventKey: `occurrence-deadline:${occurrenceId}:${recipientId}:${kind}:${deadlineAt.getTime()}:${suffix}`,
        createdAt: now,
      });
      return 1;
    });
  }

  private async createRefundRecords(
    transaction: Prisma.TransactionClient,
    cancellationId: string,
    payments: Array<{
      id: string;
      amountCents: number;
      attempts: Array<{ gatewayPaymentId: string | null }>;
    }>,
    refundCents: number,
  ) {
    const paymentIds = payments.map((payment) => payment.id);
    const outstandingRefunds =
      paymentIds.length === 0
        ? []
        : await transaction.contractRefund.findMany({
            where: {
              paymentId: { in: paymentIds },
              status: {
                in: [
                  'REQUESTED',
                  'PROCESSING',
                  'STAGING_SIMULATED',
                  'CONFIRMED',
                ],
              },
            },
            select: { paymentId: true, amountCents: true },
          });
    const reservedByPayment = new Map<string, number>();
    for (const refund of outstandingRefunds) {
      reservedByPayment.set(
        refund.paymentId,
        (reservedByPayment.get(refund.paymentId) ?? 0) + refund.amountCents,
      );
    }
    let remaining = refundCents;
    for (const payment of payments) {
      if (remaining <= 0) break;
      const available = Math.max(
        0,
        payment.amountCents - (reservedByPayment.get(payment.id) ?? 0),
      );
      const amountCents = Math.min(available, remaining);
      if (amountCents <= 0) continue;
      await transaction.contractRefund.create({
        data: {
          cancellationId,
          paymentId: payment.id,
          amountCents,
          ...(payment.attempts[0]?.gatewayPaymentId
            ? { gatewayPaymentId: payment.attempts[0].gatewayPaymentId }
            : {}),
        },
      });
      remaining -= amountCents;
    }
    if (remaining > 0) {
      throw new ConflictException(
        'The agreed refund exceeds the amounts paid and cannot be allocated.',
      );
    }
  }

  private async applyProviderLiabilityRefund(
    actorId: string,
    occurrenceId: string,
    justification: string,
    now: Date,
  ) {
    const cancellation = await this.prisma.$transaction(async (transaction) => {
      await this.lockOccurrence(transaction, occurrenceId);
      const occurrence = await transaction.occurrence.findUnique({
        where: { id: occurrenceId },
        include: {
          contract: {
            include: {
              payments: {
                where: { status: 'PAID' },
                include: {
                  attempts: {
                    where: { status: 'PAID' },
                    orderBy: { attemptNumber: 'desc' },
                    take: 1,
                  },
                },
                orderBy: { stage: 'asc' },
              },
            },
          },
        },
      });
      if (!occurrence) throw new NotFoundException('Occurrence not found.');
      const existing = await transaction.contractCancellation.findFirst({
        where: { occurrenceId, kind: 'OCCURRENCE_DECISION' },
      });
      if (existing) return existing;
      const paymentIds = occurrence.contract.payments.map(
        (payment) => payment.id,
      );
      const previousRefunds =
        paymentIds.length === 0
          ? []
          : await transaction.contractRefund.findMany({
              where: { paymentId: { in: paymentIds } },
              select: { amountCents: true },
            });
      const paidTotal = occurrence.contract.payments.reduce(
        (sum, payment) => sum + payment.amountCents,
        0,
      );
      const alreadyAllocated = previousRefunds.reduce(
        (sum, refund) => sum + refund.amountCents,
        0,
      );
      const additionalRefund = Math.max(0, paidTotal - alreadyAllocated);
      const created = await transaction.contractCancellation.create({
        data: {
          contractId: occurrence.contractId,
          occurrenceId,
          initiatedById: actorId,
          kind: 'OCCURRENCE_DECISION',
          status: 'EFFECTIVE',
          reason: justification,
          refundCents: paidTotal,
          terms:
            'Provider breach confirmed: full refund of amounts paid requested.',
          requestedAt: now,
          confirmedAt: now,
          cancelledAt: now,
        },
      });
      if (occurrence.contract.status !== 'CANCELLED') {
        await transaction.contract.update({
          where: { id: occurrence.contractId },
          data: { status: 'CANCELLED' },
        });
      }
      if (additionalRefund > 0) {
        await this.createRefundRecords(
          transaction,
          created.id,
          occurrence.contract.payments,
          additionalRefund,
        );
      }
      await transaction.occurrenceAuditEvent.create({
        data: {
          occurrenceId,
          actorId,
          action: 'CANCELLATION_EFFECTIVE',
          reason: justification,
          metadata: {
            cancellationId: created.id,
            refundCents: paidTotal,
            additionalRefundCents: additionalRefund,
          },
          occurredAt: now,
        },
      });
      await this.notifyCancellation(
        transaction,
        occurrence.contract.clientId,
        occurrence.contractId,
        created.id,
        'Reembolso solicitado após decisão administrativa',
        'A decisão confirmou descumprimento do prestador. Foi solicitado o reembolso integral dos valores pagos; o gateway está em ambiente de simulação.',
        now,
      );
      return created;
    });
    const refunds = await this.processRefunds(cancellation.id, now);
    return { cancellation, refunds };
  }

  private notifyCancellation(
    transaction: Prisma.TransactionClient,
    userId: string,
    contractId: string,
    cancellationId: string,
    title: string,
    message: string,
    now: Date,
  ) {
    return this.notifications.createInTransaction(transaction, {
      userId,
      type: 'CANCELLATION_REQUESTED',
      title,
      message,
      resourceType: 'CONTRACT',
      resourceId: contractId,
      eventKey: `cancellation:${cancellationId}:${userId}`,
      createdAt: now,
    });
  }

  private async requireActiveUser(userId: string): Promise<OccurrenceActor> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, status: true },
    });
    if (!user || user.status !== 'ACTIVE') {
      throw new ForbiddenException('Active account required.');
    }
    return user as OccurrenceActor;
  }

  private async requireAdmin(userId: string) {
    const user = await this.requireActiveUser(userId);
    if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Administrator access required.');
    }
    return user;
  }

  private async requireSuperAdmin(userId: string) {
    const user = await this.requireActiveUser(userId);
    if (user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('SUPER_ADMIN access required.');
    }
    return user;
  }

  private assertCanHandle(
    assignedAdminId: string | null,
    recusals: Array<{ resolvedAt: Date | null; resolution: string | null }>,
    actorId: string,
  ) {
    if (assignedAdminId !== actorId) {
      throw new ForbiddenException(
        'Only the assigned administrator can conduct this action.',
      );
    }
    if (
      recusals.some(
        (recusal) => !recusal.resolvedAt || recusal.resolution === 'APPROVED',
      )
    ) {
      throw new ForbiddenException(
        'A recused administrator cannot conduct this action.',
      );
    }
  }

  private lockOccurrence(
    transaction: Prisma.TransactionClient,
    occurrenceId: string,
  ) {
    return transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "occurrences" WHERE "id" = ${occurrenceId}::uuid FOR UPDATE
    `;
  }
}
