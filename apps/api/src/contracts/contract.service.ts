import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationService } from '../notifications/notification.service.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FINAL_PAYMENT_WINDOW_MS = 24 * 60 * 60_000;

@Injectable()
export class ContractService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(NotificationService)
    private readonly notifications: NotificationService,
  ) {}

  async listMine(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, status: true },
    });
    if (
      !user ||
      user.status !== 'ACTIVE' ||
      (user.role !== 'CLIENT' && user.role !== 'PROVIDER')
    ) {
      throw new ForbiddenException('Marketplace access denied.');
    }
    return this.prisma.contract.findMany({
      where:
        user.role === 'CLIENT' ? { clientId: userId } : { providerId: userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        totalAmountCents: true,
        status: true,
        acceptedAt: true,
        initialPaymentDueAt: true,
        completedAt: true,
        finalPaymentDueAt: true,
        finalPaymentReminderAt: true,
        serviceRequest: {
          select: { id: true, title: true, city: true, state: true },
        },
        proposal: {
          select: { description: true, estimatedCompletionAt: true },
        },
        cancellationRequests: {
          orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            initiatedById: true,
            kind: true,
            status: true,
            reason: true,
            refundCents: true,
            terms: true,
            requestedAt: true,
            confirmedAt: true,
            cancelledAt: true,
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
        payments: {
          orderBy: { stage: 'asc' },
          select: {
            id: true,
            stage: true,
            amountCents: true,
            status: true,
            dueAt: true,
            paidAt: true,
            attempts: {
              orderBy: { attemptNumber: 'desc' },
              select: {
                id: true,
                attemptNumber: true,
                method: true,
                status: true,
                environment: true,
                simulated: true,
                createdAt: true,
                completedAt: true,
              },
            },
          },
        },
      },
    });
  }

  async completeService(
    providerId: string,
    contractId: string,
    now = new Date(),
  ) {
    if (!UUID_PATTERN.test(contractId)) {
      throw new BadRequestException('Invalid contract identifier.');
    }
    const provider = await this.prisma.user.findUnique({
      where: { id: providerId },
      select: { role: true, status: true },
    });
    if (
      !provider ||
      provider.role !== 'PROVIDER' ||
      provider.status !== 'ACTIVE'
    ) {
      throw new ForbiddenException(
        'Only active providers can complete services.',
      );
    }

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "contracts"
        WHERE "id" = ${contractId}::uuid
        FOR UPDATE
      `;
      const contract = await transaction.contract.findUnique({
        where: { id: contractId },
        select: {
          id: true,
          providerId: true,
          clientId: true,
          totalAmountCents: true,
          status: true,
        },
      });
      if (!contract || contract.providerId !== providerId) {
        throw new NotFoundException('Contract not found.');
      }
      if (contract.status !== 'IN_PROGRESS') {
        throw new ConflictException(
          'Only contracts in progress can be marked as completed.',
        );
      }

      const finalPaymentDueAt = new Date(
        now.getTime() + FINAL_PAYMENT_WINDOW_MS,
      );
      const finalAmountCents =
        contract.totalAmountCents - Math.floor(contract.totalAmountCents / 2);
      await transaction.contract.update({
        where: { id: contractId },
        data: {
          status: 'AWAITING_FINAL_PAYMENT',
          completedAt: now,
          finalPaymentDueAt,
          finalPaymentReminderAt: null,
        },
      });
      await transaction.payment.create({
        data: {
          contractId,
          stage: 'FINAL',
          amountCents: finalAmountCents,
          status: 'PENDING',
          dueAt: finalPaymentDueAt,
        },
      });
      await this.notifications.createInTransaction(transaction, {
        userId: contract.clientId,
        type: 'SERVICE_COMPLETED',
        title: 'Serviço marcado como concluído',
        message:
          'O prestador informou a conclusão do serviço. Consulte a contratação para acompanhar o pagamento final.',
        resourceType: 'CONTRACT',
        resourceId: contractId,
        eventKey: `service-completed:${contractId}`,
        createdAt: now,
      });
      return {
        contractId,
        status: 'AWAITING_FINAL_PAYMENT',
        finalPaymentDueAt,
      };
    });
  }
}
