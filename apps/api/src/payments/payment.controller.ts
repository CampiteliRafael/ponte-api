import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PaymentQueryService } from './payment-query.service.js';
import { PaymentService } from './payment.service.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class PaymentController {
  constructor(
    private readonly payments: PaymentService,
    private readonly queries: PaymentQueryService,
  ) {}

  @Post('payments')
  @HttpCode(HttpStatus.CREATED)
  createPayment(
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    if (
      !body ||
      typeof body.contractId !== 'string' ||
      typeof body.stage !== 'string' ||
      typeof body.method !== 'string' ||
      Object.keys(body).some(
        (key) => !['contractId', 'stage', 'method'].includes(key),
      )
    ) {
      throw new BadRequestException(
        'contractId, stage, and method are required; amount and status are server-controlled.',
      );
    }
    return this.payments.createAttempt(
      request.user!.id,
      body.contractId,
      body.stage,
      body.method,
    );
  }

  @Post('contracts/:contractId/payments/:stage/attempts')
  @HttpCode(HttpStatus.CREATED)
  createAttempt(
    @Param('contractId') contractId: string,
    @Param('stage') stage: string,
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    if (
      !body ||
      typeof body.method !== 'string' ||
      Object.keys(body).some((key) => key !== 'method')
    ) {
      throw new BadRequestException(
        'Only the payment method (PIX or CARD) is accepted.',
      );
    }
    return this.payments.createAttempt(
      request.user!.id,
      contractId,
      stage,
      body.method,
    );
  }

  @Post('payments/:paymentId/attempts/:attemptId/simulate-approval')
  @HttpCode(HttpStatus.OK)
  simulateApproval(
    @Param('paymentId') paymentId: string,
    @Param('attemptId') attemptId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payments.simulateAction(
      request.user!.id,
      paymentId,
      attemptId,
      'approve',
    );
  }

  @Post('payments/:paymentId/attempts/:attemptId/simulate-decline')
  @HttpCode(HttpStatus.OK)
  simulateDecline(
    @Param('paymentId') paymentId: string,
    @Param('attemptId') attemptId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payments.simulateAction(
      request.user!.id,
      paymentId,
      attemptId,
      'decline',
    );
  }

  @Get('payments')
  list(
    @Req() request: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedPage = page === undefined ? 1 : Number(page);
    const parsedLimit = limit === undefined ? 20 : Number(limit);
    if (
      !Number.isSafeInteger(parsedPage) ||
      parsedPage < 1 ||
      !Number.isSafeInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 100
    ) {
      throw new BadRequestException(
        'Pagination must use page >= 1 and limit between 1 and 100.',
      );
    }
    return this.queries.listForClient(
      request.user!.id,
      parsedPage,
      parsedLimit,
    );
  }

  @Get('payments/:paymentId')
  getById(
    @Req() request: AuthenticatedRequest,
    @Param('paymentId') paymentId: string,
  ) {
    return this.queries.getForClient(request.user!.id, paymentId);
  }
}
