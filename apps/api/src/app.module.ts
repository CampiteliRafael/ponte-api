import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { Argon2AdmissionService } from './auth/argon2-admission.service.js';
import { AuthIdentifierService } from './auth/auth-identifier.service.js';
import { AuthAttemptTransactionService } from './auth/auth-attempt-transaction.service.js';
import { AuthAttemptStateService } from './auth/auth-attempt-state.service.js';
import { SessionService } from './auth/session.service.js';
import { AuthRetentionService } from './auth/auth-retention.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { PasswordHasherService } from './auth/password-hasher.service.js';
import { ProgressiveLoginDelayService } from './auth/progressive-login-delay.service.js';
import { DatabaseHealthController } from './health/database-health.controller.js';
import { PrismaService } from './prisma/prisma.service.js';
import { UserProfileService } from './users/user-profile.service.js';
import { AccountStatusService } from './users/account-status.service.js';
import { AccountManagementService } from './users/account-management.service.js';
import { AccountBlockReviewController } from './users/account-block-review.controller.js';
import { AccountAdminController } from './users/account-admin.controller.js';
import { SecurityAlertController } from './users/security-alert.controller.js';
import { EmailVerificationService } from './users/email-verification.service.js';
import { ServiceRequestController } from './service-requests/service-request.controller.js';
import { ServiceRequestService } from './service-requests/service-request.service.js';
import { ProposalController } from './proposals/proposal.controller.js';
import { ProposalService } from './proposals/proposal.service.js';
import { PaymentController } from './payments/payment.controller.js';
import { PaymentGatewayService } from './payments/payment-gateway.service.js';
import { PaymentService } from './payments/payment.service.js';
import { ContractController } from './contracts/contract.controller.js';
import { ContractService } from './contracts/contract.service.js';
import { ProviderProfileController } from './providers/provider-profile.controller.js';
import { ProviderProfileService } from './providers/provider-profile.service.js';
import { NotificationController } from './notifications/notification.controller.js';
import { NotificationService } from './notifications/notification.service.js';
import { OccurrenceController } from './occurrences/occurrence.controller.js';
import { OccurrenceService } from './occurrences/occurrence.service.js';

@Module({
  controllers: [
    AppController,
    DatabaseHealthController,
    AuthController,
    AccountAdminController,
    AccountBlockReviewController,
    SecurityAlertController,
    ServiceRequestController,
    ProposalController,
    PaymentController,
    ContractController,
    ProviderProfileController,
    NotificationController,
    OccurrenceController,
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
    AuthRetentionService,
    SessionService,
    AuthService,
    ProgressiveLoginDelayService,
    UserProfileService,
    AccountStatusService,
    AccountManagementService,
    EmailVerificationService,
    ServiceRequestService,
    ProposalService,
    PaymentGatewayService,
    PaymentService,
    ContractService,
    ProviderProfileService,
    NotificationService,
    OccurrenceService,
  ],
  exports: [
    PrismaService,
    Argon2AdmissionService,
    PasswordHasherService,
    AuthIdentifierService,
    AuthAttemptTransactionService,
    AuthAttemptStateService,
    AuthRetentionService,
    SessionService,
    AuthService,
    ProgressiveLoginDelayService,
    UserProfileService,
    AccountStatusService,
    EmailVerificationService,
    ServiceRequestService,
  ],
})
export class AppModule {}
