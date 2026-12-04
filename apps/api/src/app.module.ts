import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { DatabaseHealthController } from './health/database-health.controller.js';
import { PrismaService } from './prisma/prisma.service.js';
import { Argon2AdmissionService } from './auth/argon2-admission.service.js';
import { AuthIdentifierService } from './auth/auth-identifier.service.js';
import { AuthAttemptTransactionService } from './auth/auth-attempt-transaction.service.js';
import { AuthAttemptStateService } from './auth/auth-attempt-state.service.js';
import { SessionService } from './auth/session.service.js';
import { AuthService } from './auth/auth.service.js';
import { PasswordHasherService } from './auth/password-hasher.service.js';
import { ProgressiveLoginDelayService } from './auth/progressive-login-delay.service.js';
import { JwtTokenService } from './auth/jwt-token.service.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { JwtAuthController } from './auth/jwt-auth.controller.js';
import { PaymentController } from './payments/payment.controller.js';
import { PaymentGatewayService } from './payments/payment-gateway.service.js';
import { PaymentService } from './payments/payment.service.js';
import { PaymentQueryService } from './payments/payment-query.service.js';
import { NotificationService } from './notifications/notification.service.js';
import { OpenApiController } from './docs/openapi.controller.js';

@Module({
  controllers: [
    AppController,
    DatabaseHealthController,
    JwtAuthController,
    PaymentController,
    OpenApiController,
  ],
  providers: [
    PrismaService,
    {
      provide: Argon2AdmissionService,
      useFactory: () => new Argon2AdmissionService(),
    },
    PasswordHasherService,
    AuthIdentifierService,
    AuthAttemptTransactionService,
    AuthAttemptStateService,
    SessionService,
    AuthService,
    ProgressiveLoginDelayService,
    JwtTokenService,
    JwtAuthGuard,
    PaymentGatewayService,
    PaymentService,
    PaymentQueryService,
    NotificationService,
  ],
})
export class AppModule {}
