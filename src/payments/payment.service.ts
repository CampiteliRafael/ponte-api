import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  PaymentAttempt as PaymentAttemptRecord,
  PaymentStatus,
  PaymentStage,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationService } from '../notifications/notification.service.js';
import {
  PaymentGatewayService,
  type GatewayPaymentMethod,
  type GatewayPaymentResponse,
} from './payment-gateway.service.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIVE_STATUSES = ['PENDING', 'PROCESSING'] as const;

function mapGatewayStatus(
  status: GatewayPaymentResponse['status'],
): PaymentStatus {
  if (status === 'refunded') {
    throw new TypeError('A refund response cannot update payment status.');
  }
  if (status === 'approved') return 'PAID';
  if (status === 'declined' || status === 'failed') return 'FAILED';
  if (status === 'cancelled') return 'CANCELLED';
  return 'PENDING';
}

@Injectable()
export class PaymentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: PaymentGatewayService,
    @Inject(NotificationService)
    private readonly notifications: NotificationService,
  ) {}

  async createAttempt(
    clientId: string,
    contractId: string,
    stage: string,
    method: unknown,
    now = new Date(),
  ) {
    this.assertUuid(contractId, 'contract');
    const paymentStage = this.parseStage(stage);
    const gatewayMethod = this.parseMethod(method);
    await this.requireActiveClient(clientId);

    const attempt = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "contracts"
        WHERE "id" = ${contractId}::uuid
        FOR UPDATE
      `;
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "payments"
        WHERE "contract_id" = ${contractId}::uuid
          AND "stage" = ${paymentStage}::"PaymentStage"
        FOR UPDATE
      `;
      const payment = await transaction.payment.findUnique({
        where: {
          contractId_stage: { contractId, stage: paymentStage },
        },
        include: {
          contract: { select: { clientId: true, status: true } },
          attempts: { orderBy: { attemptNumber: 'desc' }, take: 1 },
        },
      });
      if (!payment || payment.contract.clientId !== clientId) {
        throw new NotFoundException('Payment not found.');
      }
      if (payment.amountCents < 1) {
        throw new BadRequestException(
          'This payment stage has no payable amount in whole cents.',
        );
      }
      const expectedStatus =
        paymentStage === 'INITIAL'
          ? 'AWAITING_INITIAL_PAYMENT'
          : 'AWAITING_FINAL_PAYMENT';
      if (payment.contract.status !== expectedStatus) {
        throw new ConflictException(
          'This payment stage is not available for the contract state.',
        );
      }
      if (payment.status === 'PAID') {
        throw new ConflictException('This payment has already been completed.');
      }
      if (paymentStage === 'INITIAL' && payment.dueAt <= now) {
        throw new ConflictException('The initial payment deadline has passed.');
      }
      const latest = payment.attempts[0];
      if (
        latest &&
        ACTIVE_STATUSES.includes(
          latest.status as (typeof ACTIVE_STATUSES)[number],
        )
      ) {
        throw new ConflictException(
          'Finish the active payment attempt before retrying.',
        );
      }

      const attemptNumber = (latest?.attemptNumber ?? 0) + 1;
      return transaction.paymentAttempt.create({
        data: {
          paymentId: payment.id,
          attemptNumber,
          method: gatewayMethod === 'pix' ? 'PIX' : 'CARD',
          status: 'PROCESSING',
          gatewayReference: `jf-${payment.id}-${attemptNumber}-${randomUUID().slice(0, 8)}`,
        },
      });
    });

    let response: GatewayPaymentResponse;
    try {
      const payment = await this.prisma.payment.findUniqueOrThrow({
        where: { id: attempt.paymentId },
        select: { amountCents: true },
      });
      response = await this.gateway.createPayment({
        amountCents: payment.amountCents,
        reference: attempt.gatewayReference,
        method: gatewayMethod,
      });
    } catch (error) {
      await this.prisma.$transaction(async (transaction) => {
        const failed = await transaction.paymentAttempt.updateMany({
          where: { id: attempt.id, status: 'PROCESSING' },
          data: {
            status: 'FAILED',
            gatewayStatus: 'gateway_error',
            completedAt: now,
          },
        });
        await transaction.payment.updateMany({
          where: { id: attempt.paymentId, status: { not: 'PAID' } },
          data: { status: 'FAILED' },
        });
        if (failed.count === 1) {
          const payment = await transaction.payment.findUnique({
            where: { id: attempt.paymentId },
            include: { contract: true },
          });
          if (payment) {
            await this.notifications.createInTransaction(transaction, {
              userId: payment.contract.clientId,
              type: 'PAYMENT_FAILED',
              title: 'Falha no pagamento',
              message:
                'Não foi possível concluir a tentativa de pagamento. Você pode consultar o histórico e tentar novamente.',
              resourceType: 'CONTRACT',
              resourceId: payment.contractId,
              eventKey: `payment-failed:${attempt.id}:${payment.contract.clientId}`,
              createdAt: now,
            });
          }
        }
      });
      throw error;
    }
    return this.toPublicAttempt(
      await this.persistGatewayResult(attempt.id, response, now),
    );
  }

  async simulateAction(
    clientId: string,
    paymentId: string,
    attemptId: string,
    action: 'approve' | 'decline',
    now = new Date(),
  ) {
    this.assertUuid(paymentId, 'payment');
    this.assertUuid(attemptId, 'payment attempt');
    await this.requireActiveClient(clientId);
    const attempt = await this.prisma.paymentAttempt.findFirst({
      where: { id: attemptId, paymentId },
      include: {
        payment: {
          include: {
            contract: { select: { clientId: true } },
          },
        },
      },
    });
    if (!attempt || attempt.payment.contract.clientId !== clientId) {
      throw new NotFoundException('Payment attempt not found.');
    }
    if (attempt.status !== 'PENDING' || !attempt.gatewayPaymentId) {
      throw new ConflictException(
        'Only a pending Staging payment attempt can be simulated.',
      );
    }
    const claimed = await this.prisma.paymentAttempt.updateMany({
      where: { id: attemptId, paymentId, status: 'PENDING' },
      data: { status: 'PROCESSING' },
    });
    if (claimed.count !== 1) {
      throw new ConflictException(
        'The payment attempt is already being processed.',
      );
    }

    let response: GatewayPaymentResponse;
    try {
      response = await this.gateway.performAction(
        attempt.gatewayPaymentId,
        action,
      );
    } catch (error) {
      await this.prisma.paymentAttempt.updateMany({
        where: { id: attemptId, status: 'PROCESSING' },
        data: { status: 'PENDING' },
      });
      throw error;
    }
    const expected = action === 'approve' ? 'approved' : 'declined';
    if (response.status !== expected) {
      await this.prisma.paymentAttempt.updateMany({
        where: { id: attemptId, status: 'PROCESSING' },
        data: { status: 'PENDING' },
      });
      throw new ConflictException(
        'The gateway did not confirm the requested simulation.',
      );
    }
    return this.toPublicAttempt(
      await this.persistGatewayResult(attemptId, response, now),
    );
  }

  async processDueDeadlines(now = new Date()) {
    const initialPaymentsExpired = await this.expireDueInitialPayments(now);
    const reminders = await this.prisma.contract.updateMany({
      where: {
        status: 'AWAITING_FINAL_PAYMENT',
        finalPaymentDueAt: { lte: now },
        finalPaymentReminderAt: null,
      },
      data: { finalPaymentReminderAt: now },
    });
    if (reminders.count > 0) {
      const dueContracts = await this.prisma.contract.findMany({
        where: {
          status: 'AWAITING_FINAL_PAYMENT',
          finalPaymentReminderAt: now,
        },
        select: { id: true, clientId: true },
      });
      for (const contract of dueContracts) {
        await this.prisma.$transaction((transaction) =>
          this.notifications.createInTransaction(transaction, {
            userId: contract.clientId,
            type: 'FINAL_PAYMENT_OVERDUE',
            title: 'Pagamento final pendente',
            message:
              'O prazo de 24 horas para o pagamento do saldo terminou. A contratação continua ativa.',
            resourceType: 'CONTRACT',
            resourceId: contract.id,
            eventKey: `final-payment-overdue:${contract.id}`,
            createdAt: now,
          }),
        );
      }
    }
    return {
      initialPaymentsExpired,
      finalPaymentRemindersCreated: reminders.count,
    };
  }

  private async expireDueInitialPayments(now: Date): Promise<number> {
    const dueContracts = await this.prisma.contract.findMany({
      where: {
        status: 'AWAITING_INITIAL_PAYMENT',
        initialPaymentDueAt: { lte: now },
      },
      select: { id: true },
      orderBy: [{ initialPaymentDueAt: 'asc' }, { id: 'asc' }],
      take: 100,
    });
    let expired = 0;
    for (const item of dueContracts) {
      const didExpire = await this.prisma.$transaction(async (transaction) => {
        await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "contracts"
          WHERE "id" = ${item.id}::uuid
          FOR UPDATE
        `;
        const contract = await transaction.contract.findUnique({
          where: { id: item.id },
          include: {
            serviceRequest: {
              select: { id: true, status: true, expiresAt: true },
            },
            proposal: { select: { id: true, status: true } },
            payments: {
              where: { stage: 'INITIAL' },
              include: {
                attempts: { orderBy: { attemptNumber: 'desc' } },
              },
            },
          },
        });
        if (
          !contract ||
          contract.status !== 'AWAITING_INITIAL_PAYMENT' ||
          contract.initialPaymentDueAt > now
        ) {
          return false;
        }
        const payment = contract.payments[0];
        if (!payment || payment.status === 'PAID') return false;
        const activeAttempt = payment.attempts.find((entry) =>
          ACTIVE_STATUSES.includes(
            entry.status as (typeof ACTIVE_STATUSES)[number],
          ),
        );
        if (activeAttempt) {
          if (!activeAttempt.gatewayPaymentId) return false;
          const gatewayResult = await this.gateway.performAction(
            activeAttempt.gatewayPaymentId,
            'cancel',
          );
          if (gatewayResult.status !== 'cancelled') return false;
          await transaction.paymentAttempt.update({
            where: { id: activeAttempt.id },
            data: {
              status: 'CANCELLED',
              gatewayStatus: gatewayResult.status,
              environment: gatewayResult.environment,
              simulated: gatewayResult.simulated,
              completedAt: now,
            },
          });
        }
        await transaction.payment.update({
          where: { id: payment.id },
          data: { status: 'CANCELLED', paidAt: null },
        });
        await transaction.contract.update({
          where: { id: contract.id },
          data: { status: 'CANCELLED' },
        });
        if (contract.proposal.status === 'ACCEPTED') {
          await transaction.proposal.update({
            where: { id: contract.proposal.id },
            data: { status: 'CANCELLED' },
          });
        }
        await transaction.serviceRequest.update({
          where: { id: contract.serviceRequest.id },
          data: {
            status:
              contract.serviceRequest.expiresAt > now ? 'OPEN' : 'EXPIRED',
          },
        });
        return true;
      });
      if (didExpire) expired += 1;
    }
    return expired;
  }

  private async persistGatewayResult(
    attemptId: string,
    response: GatewayPaymentResponse,
    now: Date,
  ) {
    const status = mapGatewayStatus(response.status);
    return this.prisma.$transaction(async (transaction) => {
      const attempt = await transaction.paymentAttempt.findUnique({
        where: { id: attemptId },
        include: { payment: { include: { contract: true } } },
      });
      if (!attempt) throw new NotFoundException('Payment attempt not found.');
      if (attempt.payment.status === 'PAID') return attempt;
      if (attempt.status !== 'PROCESSING' && attempt.status !== 'PENDING') {
        throw new ConflictException('The payment attempt is no longer active.');
      }
      const completedAt =
        status === 'PAID' || status === 'FAILED' || status === 'CANCELLED'
          ? now
          : null;
      await transaction.paymentAttempt.update({
        where: { id: attemptId },
        data: {
          status,
          gatewayPaymentId: response.id,
          gatewayStatus: response.status,
          environment: response.environment,
          simulated: response.simulated,
          completedAt,
        },
      });
      await transaction.payment.update({
        where: { id: attempt.paymentId },
        data: { status, paidAt: status === 'PAID' ? now : null },
      });
      if (status === 'PAID') {
        const nextStatus =
          attempt.payment.stage === 'INITIAL' ? 'IN_PROGRESS' : 'PAID';
        const currentStatus =
          attempt.payment.stage === 'INITIAL'
            ? 'AWAITING_INITIAL_PAYMENT'
            : 'AWAITING_FINAL_PAYMENT';
        await transaction.contract.updateMany({
          where: { id: attempt.payment.contractId, status: currentStatus },
          data: {
            status: nextStatus,
            ...(attempt.payment.stage === 'FINAL'
              ? { finalPaymentReminderAt: null }
              : {}),
          },
        });
        for (const userId of [
          attempt.payment.contract.clientId,
          attempt.payment.contract.providerId,
        ]) {
          await this.notifications.createInTransaction(transaction, {
            userId,
            type: 'PAYMENT_CONFIRMED',
            title: 'Pagamento confirmado',
            message: `O pagamento ${attempt.payment.stage === 'INITIAL' ? 'inicial' : 'final'} foi aprovado no ambiente Staging (simulação).`,
            resourceType: 'CONTRACT',
            resourceId: attempt.payment.contractId,
            eventKey: `payment-confirmed:${attempt.id}:${userId}`,
            createdAt: now,
          });
        }
      } else if (status === 'FAILED') {
        await this.notifications.createInTransaction(transaction, {
          userId: attempt.payment.contract.clientId,
          type: 'PAYMENT_FAILED',
          title: 'Pagamento não aprovado',
          message:
            'A tentativa de pagamento não foi aprovada. Consulte a contratação para verificar o histórico.',
          resourceType: 'CONTRACT',
          resourceId: attempt.payment.contractId,
          eventKey: `payment-failed:${attempt.id}:${attempt.payment.contract.clientId}`,
          createdAt: now,
        });
      }
      return transaction.paymentAttempt.findUniqueOrThrow({
        where: { id: attemptId },
      });
    });
  }

  private toPublicAttempt(
    attempt: Pick<
      PaymentAttemptRecord,
      | 'id'
      | 'attemptNumber'
      | 'method'
      | 'status'
      | 'environment'
      | 'simulated'
      | 'createdAt'
      | 'completedAt'
    >,
  ) {
    return {
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      method: attempt.method,
      status: attempt.status,
      environment: attempt.environment,
      simulated: attempt.simulated,
      createdAt: attempt.createdAt,
      completedAt: attempt.completedAt,
    };
  }

  private async requireActiveClient(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, status: true },
    });
    if (!user || user.role !== 'CLIENT' || user.status !== 'ACTIVE') {
      throw new ForbiddenException('Only active clients can manage payments.');
    }
  }

  private parseStage(value: string): PaymentStage {
    if (value !== 'INITIAL' && value !== 'FINAL') {
      throw new BadRequestException('Invalid payment stage.');
    }
    return value;
  }

  private parseMethod(value: unknown): GatewayPaymentMethod {
    if (value === 'PIX') return 'pix';
    if (value === 'CARD') return 'card';
    throw new BadRequestException('Payment method must be PIX or CARD.');
  }

  private assertUuid(value: string, entity: string) {
    if (!UUID_PATTERN.test(value)) {
      throw new BadRequestException(`Invalid ${entity} identifier.`);
    }
  }
}
