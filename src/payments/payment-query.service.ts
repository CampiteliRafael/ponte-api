import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  PaymentStage,
  PaymentStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class PaymentQueryService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertClient(clientId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: clientId },
      select: { role: true, status: true },
    });
    if (!user || user.role !== 'CLIENT' || user.status !== 'ACTIVE') {
      throw new ForbiddenException('Only active clients can consult payments.');
    }
  }

  async listForClient(
    clientId: string,
    page = 1,
    limit = 20,
    stage?: PaymentStage,
    status?: PaymentStatus,
  ) {
    await this.assertClient(clientId);
    const safePage = Number.isSafeInteger(page) && page > 0 ? page : 1;
    const safeLimit =
      Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 100) : 20;
    const where = {
      contract: { clientId },
      ...(stage ? { stage } : {}),
      ...(status ? { status } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
        include: { attempts: { orderBy: { attemptNumber: 'asc' } } },
      }),
      this.prisma.payment.count({ where }),
    ]);
    return {
      data: items.map((payment) => ({
        id: payment.id,
        contractId: payment.contractId,
        stage: payment.stage,
        amountCents: payment.amountCents,
        status: payment.status,
        dueAt: payment.dueAt,
        paidAt: payment.paidAt,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
        attempts: payment.attempts.map((attempt) => ({
          id: attempt.id,
          attemptNumber: attempt.attemptNumber,
          method: attempt.method,
          status: attempt.status,
          environment: attempt.environment,
          simulated: attempt.simulated,
          createdAt: attempt.createdAt,
          completedAt: attempt.completedAt,
        })),
      })),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
      filters: {
        ...(stage ? { stage } : {}),
        ...(status ? { status } : {}),
      },
    };
  }

  async getForClient(clientId: string, paymentId: string) {
    await this.assertClient(clientId);
    if (!UUID_PATTERN.test(paymentId))
      throw new NotFoundException('Payment not found.');
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, contract: { clientId } },
      include: { attempts: { orderBy: { attemptNumber: 'asc' } } },
    });
    if (!payment) throw new NotFoundException('Payment not found.');
    return {
      id: payment.id,
      contractId: payment.contractId,
      stage: payment.stage,
      amountCents: payment.amountCents,
      status: payment.status,
      dueAt: payment.dueAt,
      paidAt: payment.paidAt,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
      attempts: payment.attempts.map((attempt) => ({
        id: attempt.id,
        attemptNumber: attempt.attemptNumber,
        method: attempt.method,
        status: attempt.status,
        environment: attempt.environment,
        simulated: attempt.simulated,
        createdAt: attempt.createdAt,
        completedAt: attempt.completedAt,
      })),
    };
  }
}
