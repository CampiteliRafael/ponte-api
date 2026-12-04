import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ContractStatus,
  ProposalStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceRequestService } from '../service-requests/service-request.service.js';
import { NotificationService } from '../notifications/notification.service.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const INITIAL_PAYMENT_WINDOW_MS = 24 * 60 * 60_000;
const MAX_AMOUNT_CENTS = 2_147_483_647;

export interface ProposalInput {
  amountCents: number;
  description: string;
  estimatedCompletionAt: string;
  notes?: string | null;
}

function parseProposalInput(input: ProposalInput) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('Invalid proposal data.');
  }

  const allowed = new Set([
    'amountCents',
    'description',
    'estimatedCompletionAt',
    'notes',
  ]);
  if (Object.keys(input).some((key) => !allowed.has(key))) {
    throw new BadRequestException('Unexpected proposal field.');
  }
  if (
    !Number.isSafeInteger(input.amountCents) ||
    input.amountCents <= 0 ||
    input.amountCents > MAX_AMOUNT_CENTS
  ) {
    throw new BadRequestException(
      'Proposal amount must be a positive integer in cents.',
    );
  }
  if (
    typeof input.description !== 'string' ||
    input.description.trim().length === 0 ||
    input.description.trim().length > 5_000
  ) {
    throw new BadRequestException('Proposal description is invalid.');
  }
  if (typeof input.estimatedCompletionAt !== 'string') {
    throw new BadRequestException('Estimated completion date is required.');
  }

  const estimatedCompletionAt = new Date(input.estimatedCompletionAt);
  if (!Number.isFinite(estimatedCompletionAt.getTime())) {
    throw new BadRequestException('Estimated completion date is invalid.');
  }

  let notes: string | null = null;
  if (input.notes !== undefined && input.notes !== null && input.notes !== '') {
    if (typeof input.notes !== 'string' || input.notes.trim().length > 1_000) {
      throw new BadRequestException('Proposal notes are invalid.');
    }
    notes = input.notes.trim();
  }

  return {
    amountCents: input.amountCents,
    description: input.description.trim(),
    estimatedCompletionAt,
    notes,
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === 'P2002' || error.code === '23505')
  );
}

@Injectable()
export class ProposalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serviceRequests: ServiceRequestService,
    @Inject(NotificationService)
    private readonly notifications: NotificationService,
  ) {}

  async create(
    providerId: string,
    requestId: string,
    input: ProposalInput,
    now = new Date(),
  ) {
    this.assertUuid(requestId, 'service request');
    await this.serviceRequests.expireDueRequests(now);
    const provider = await this.requireUser(providerId, 'PROVIDER');
    const parsed = parseProposalInput(input);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "provider_profiles"
          WHERE "user_id" = ${provider.id}::uuid
          FOR SHARE
        `;
        const providerProfile = await transaction.providerProfile.findUnique({
          where: { userId: provider.id },
          select: { isActive: true },
        });
        if (!providerProfile?.isActive) {
          throw new ForbiddenException(
            'Activate your public profile before sending new proposals.',
          );
        }

        await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "service_requests"
          WHERE "id" = ${requestId}::uuid
          FOR UPDATE
        `;

        const request = await transaction.serviceRequest.findUnique({
          where: { id: requestId },
          select: {
            id: true,
            clientId: true,
            title: true,
            status: true,
            expiresAt: true,
          },
        });
        if (!request) {
          throw new NotFoundException('Service request not found.');
        }
        if (request.status !== 'OPEN' || request.expiresAt <= now) {
          throw new ConflictException(
            'This service request is no longer accepting proposals.',
          );
        }

        const proposal = await transaction.proposal.create({
          data: {
            serviceRequestId: requestId,
            providerId: provider.id,
            ...parsed,
            status: 'PENDING',
          },
          select: this.proposalSelection,
        });
        await this.notifications.createInTransaction(transaction, {
          userId: request.clientId,
          type: 'PROPOSAL_RECEIVED',
          title: 'Nova proposta recebida',
          message: `Sua solicitação "${request.title}" recebeu uma nova proposta.`,
          resourceType: 'SERVICE_REQUEST',
          resourceId: request.id,
          eventKey: `proposal-received:${proposal.id}:${request.clientId}`,
          createdAt: now,
        });
        return proposal;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          'You already have an active proposal for this service request.',
        );
      }
      throw error;
    }
  }

  async listForRequest(clientId: string, requestId: string) {
    this.assertUuid(requestId, 'service request');
    await this.serviceRequests.expireDueRequests();
    await this.requireUser(clientId, 'CLIENT');

    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: requestId },
      select: { clientId: true },
    });
    if (!request || request.clientId !== clientId) {
      throw new NotFoundException('Service request not found.');
    }

    return this.prisma.proposal.findMany({
      where: { serviceRequestId: requestId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        ...this.proposalSelection,
        provider: {
          select: {
            fullName: true,
            providerProfile: {
              select: { professionalName: true },
            },
          },
        },
      },
    });
  }

  async listMine(providerId: string) {
    await this.serviceRequests.expireDueRequests();
    await this.requireUser(providerId, 'PROVIDER');

    return this.prisma.proposal.findMany({
      where: { providerId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        ...this.proposalSelection,
        serviceRequest: {
          select: {
            id: true,
            title: true,
            status: true,
            city: true,
            state: true,
            attachments: {
              select: { id: true, originalName: true, sizeBytes: true },
            },
          },
        },
      },
    });
  }

  async update(
    providerId: string,
    proposalId: string,
    input: ProposalInput,
    now = new Date(),
  ) {
    this.assertUuid(proposalId, 'proposal');
    await this.serviceRequests.expireDueRequests(now);
    await this.requireUser(providerId, 'PROVIDER');
    const parsed = parseProposalInput(input);

    return this.prisma.$transaction(async (transaction) => {
      const reference = await transaction.proposal.findUnique({
        where: { id: proposalId },
        select: { serviceRequestId: true },
      });
      if (!reference) throw new NotFoundException('Proposal not found.');

      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "service_requests"
        WHERE "id" = ${reference.serviceRequestId}::uuid
        FOR UPDATE
      `;
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "proposals"
        WHERE "id" = ${proposalId}::uuid
        FOR UPDATE
      `;

      const proposal = await transaction.proposal.findUnique({
        where: { id: proposalId },
        select: {
          id: true,
          serviceRequestId: true,
          providerId: true,
          amountCents: true,
          description: true,
          estimatedCompletionAt: true,
          notes: true,
          status: true,
          version: true,
        },
      });
      if (!proposal || proposal.providerId !== providerId) {
        throw new NotFoundException('Proposal not found.');
      }
      const request = await transaction.serviceRequest.findUnique({
        where: { id: proposal.serviceRequestId },
        select: { status: true, expiresAt: true },
      });
      if (
        proposal.status !== 'PENDING' ||
        request?.status !== 'OPEN' ||
        !request ||
        request.expiresAt <= now
      ) {
        throw new ConflictException(
          'Only pending proposals for open requests can be edited.',
        );
      }

      await transaction.proposalVersion.create({
        data: {
          proposalId,
          versionNumber: proposal.version,
          amountCents: proposal.amountCents,
          description: proposal.description,
          estimatedCompletionAt: proposal.estimatedCompletionAt,
          notes: proposal.notes,
          changedAt: now,
        },
      });

      return transaction.proposal.update({
        where: { id: proposalId },
        data: { ...parsed, version: { increment: 1 } },
        select: this.proposalSelection,
      });
    });
  }

  async withdraw(providerId: string, proposalId: string, now = new Date()) {
    return this.changePendingProposal(
      providerId,
      proposalId,
      'PROVIDER',
      'WITHDRAWN',
      now,
    );
  }

  async reject(clientId: string, proposalId: string, now = new Date()) {
    return this.changePendingProposal(
      clientId,
      proposalId,
      'CLIENT',
      'REJECTED',
      now,
    );
  }

  async accept(clientId: string, proposalId: string, now = new Date()) {
    this.assertUuid(proposalId, 'proposal');
    await this.serviceRequests.expireDueRequests(now);
    await this.requireUser(clientId, 'CLIENT');

    return this.prisma.$transaction(async (transaction) => {
      const reference = await transaction.proposal.findUnique({
        where: { id: proposalId },
        select: { serviceRequestId: true },
      });
      if (!reference) throw new NotFoundException('Proposal not found.');

      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "service_requests"
        WHERE "id" = ${reference.serviceRequestId}::uuid
        FOR UPDATE
      `;

      const request = await transaction.serviceRequest.findUnique({
        where: { id: reference.serviceRequestId },
        select: {
          id: true,
          clientId: true,
          status: true,
          expiresAt: true,
        },
      });
      if (!request || request.clientId !== clientId) {
        throw new NotFoundException('Service request not found.');
      }
      if (request.status !== 'OPEN' || request.expiresAt <= now) {
        throw new ConflictException(
          'This service request is no longer accepting proposal decisions.',
        );
      }

      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "proposals"
        WHERE "id" = ${proposalId}::uuid
        FOR UPDATE
      `;
      const proposal = await transaction.proposal.findUnique({
        where: { id: proposalId },
        select: {
          id: true,
          serviceRequestId: true,
          providerId: true,
          amountCents: true,
          status: true,
        },
      });
      if (
        !proposal ||
        proposal.serviceRequestId !== request.id ||
        proposal.status !== 'PENDING'
      ) {
        throw new ConflictException('Only a pending proposal can be accepted.');
      }

      const provider = await transaction.user.findUnique({
        where: { id: proposal.providerId },
        select: { status: true, role: true },
      });
      if (
        !provider ||
        provider.status !== 'ACTIVE' ||
        provider.role !== 'PROVIDER'
      ) {
        throw new ConflictException(
          'The proposal provider is not eligible for this contract.',
        );
      }

      const accepted = await transaction.proposal.update({
        where: { id: proposalId },
        data: { status: 'ACCEPTED' },
        select: this.proposalSelection,
      });
      const rejectedProposals = await transaction.proposal.findMany({
        where: {
          serviceRequestId: request.id,
          id: { not: proposalId },
          status: 'PENDING',
        },
        select: { id: true, providerId: true },
      });
      await transaction.proposal.updateMany({
        where: {
          serviceRequestId: request.id,
          id: { not: proposalId },
          status: 'PENDING',
        },
        data: { status: 'REJECTED' },
      });
      await transaction.serviceRequest.update({
        where: { id: request.id },
        data: { status: 'CONTRACTED' },
      });

      const contract = await transaction.contract.create({
        data: {
          serviceRequestId: request.id,
          proposalId,
          clientId,
          providerId: proposal.providerId,
          totalAmountCents: proposal.amountCents,
          status: 'AWAITING_INITIAL_PAYMENT' satisfies ContractStatus,
          acceptedAt: now,
          initialPaymentDueAt: new Date(
            now.getTime() + INITIAL_PAYMENT_WINDOW_MS,
          ),
        },
      });
      await transaction.payment.create({
        data: {
          contractId: contract.id,
          stage: 'INITIAL',
          amountCents: Math.floor(contract.totalAmountCents / 2),
          status: 'PENDING',
          dueAt: contract.initialPaymentDueAt,
        },
      });
      await this.notifications.createInTransaction(transaction, {
        userId: proposal.providerId,
        type: 'PROPOSAL_ACCEPTED',
        title: 'Sua proposta foi aceita',
        message:
          'O cliente aceitou sua proposta. A contratação aguarda o pagamento inicial.',
        resourceType: 'CONTRACT',
        resourceId: contract.id,
        eventKey: `proposal-accepted:${proposal.id}:${proposal.providerId}`,
        createdAt: now,
      });
      await Promise.all(
        rejectedProposals.map((rejected) =>
          this.notifications.createInTransaction(transaction, {
            userId: rejected.providerId,
            type: 'PROPOSAL_REJECTED',
            title: 'Proposta não selecionada',
            message: 'O cliente escolheu outra proposta para esta solicitação.',
            resourceType: 'PROPOSAL',
            resourceId: rejected.id,
            eventKey: `proposal-rejected:${rejected.id}:${rejected.providerId}`,
            createdAt: now,
          }),
        ),
      );

      return { proposal: accepted, contract };
    });
  }

  private async changePendingProposal(
    actorId: string,
    proposalId: string,
    role: 'CLIENT' | 'PROVIDER',
    nextStatus: Extract<ProposalStatus, 'WITHDRAWN' | 'REJECTED'>,
    now: Date,
  ) {
    this.assertUuid(proposalId, 'proposal');
    await this.serviceRequests.expireDueRequests(now);
    await this.requireUser(actorId, role);

    return this.prisma.$transaction(async (transaction) => {
      const reference = await transaction.proposal.findUnique({
        where: { id: proposalId },
        select: { serviceRequestId: true },
      });
      if (!reference) throw new NotFoundException('Proposal not found.');

      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "service_requests"
        WHERE "id" = ${reference.serviceRequestId}::uuid
        FOR UPDATE
      `;
      const proposal = await transaction.proposal.findUnique({
        where: { id: proposalId },
        select: {
          id: true,
          serviceRequestId: true,
          providerId: true,
          status: true,
        },
      });
      if (!proposal) throw new NotFoundException('Proposal not found.');

      if (role === 'PROVIDER' && proposal.providerId !== actorId) {
        throw new NotFoundException('Proposal not found.');
      }
      const request = await transaction.serviceRequest.findUnique({
        where: { id: proposal.serviceRequestId },
        select: { clientId: true, status: true, expiresAt: true },
      });
      if (!request) throw new NotFoundException('Service request not found.');
      if (role === 'CLIENT' && request.clientId !== actorId) {
        throw new NotFoundException('Proposal not found.');
      }
      if (
        request.status !== 'OPEN' ||
        request.expiresAt <= now ||
        proposal.status !== 'PENDING'
      ) {
        throw new ConflictException(
          'Only pending proposals for open requests can be changed.',
        );
      }

      const updated = await transaction.proposal.update({
        where: { id: proposalId },
        data: { status: nextStatus },
        select: this.proposalSelection,
      });
      if (nextStatus === 'REJECTED') {
        await this.notifications.createInTransaction(transaction, {
          userId: proposal.providerId,
          type: 'PROPOSAL_REJECTED',
          title: 'Sua proposta foi recusada',
          message: 'O cliente recusou sua proposta.',
          resourceType: 'PROPOSAL',
          resourceId: proposal.id,
          eventKey: `proposal-rejected:${proposal.id}:${proposal.providerId}`,
          createdAt: now,
        });
      }
      return updated;
    });
  }

  private async requireUser(userId: string, role: 'CLIENT' | 'PROVIDER') {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, status: true },
    });
    if (!user || user.status !== 'ACTIVE' || user.role !== role) {
      throw new ForbiddenException(
        role === 'CLIENT'
          ? 'Only active clients can manage proposals for their requests.'
          : 'Only active providers can manage proposals.',
      );
    }

    return user;
  }

  private assertUuid(value: string, entity: string) {
    if (!UUID_PATTERN.test(value)) {
      throw new BadRequestException(`Invalid ${entity} identifier.`);
    }
  }

  private readonly proposalSelection = {
    id: true,
    serviceRequestId: true,
    amountCents: true,
    description: true,
    estimatedCompletionAt: true,
    notes: true,
    status: true,
    version: true,
    createdAt: true,
    updatedAt: true,
    versions: {
      orderBy: { versionNumber: 'desc' },
      select: {
        versionNumber: true,
        amountCents: true,
        description: true,
        estimatedCompletionAt: true,
        notes: true,
        changedAt: true,
      },
    },
  } as const;
}
