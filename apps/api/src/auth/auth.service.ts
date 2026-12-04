import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizeEmailAddress } from '../users/email-address.js';
import { Argon2AdmissionUnavailableError } from './argon2-admission.service.js';
import { AuthAttemptStateService } from './auth-attempt-state.service.js';
import { AuthIdentifierService } from './auth-identifier.service.js';
import { PasswordHasherService } from './password-hasher.service.js';
import { ProgressiveLoginDelayService } from './progressive-login-delay.service.js';
import { SessionService, type CreatedSession } from './session.service.js';

export interface LoginInput {
  email: string;
  password: string;
}

interface LoginUser {
  id: string;
  fullName: string;
  email: string;
  emailVerifiedAt: Date | null;
  role: string;
  status: string;
  passwordChangeRequired: boolean;
}

export interface BlockReviewCredentialInput {
  email: unknown;
  password: unknown;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasherService,
    private readonly identifiers: AuthIdentifierService,
    private readonly attempts: AuthAttemptStateService,
    private readonly sessions: SessionService,
    private readonly loginDelay: ProgressiveLoginDelayService,
  ) {}

  async login(
    input: LoginInput,
    clientIp: string,
    signal?: AbortSignal,
  ): Promise<{ user: LoginUser; session: CreatedSession }>;
  async login(
    input: LoginInput,
    clientIp: string,
    signal: AbortSignal | undefined,
    createSession: false,
  ): Promise<{ user: LoginUser }>;
  async login(
    input: LoginInput,
    clientIp: string,
    signal: AbortSignal | undefined = undefined,
    createSession = true,
  ): Promise<{ user: LoginUser; session?: CreatedSession }> {
    if (signal?.aborted) {
      throw new ServiceUnavailableException(
        'Authentication is temporarily unavailable.',
      );
    }

    if (typeof clientIp !== 'string' || clientIp.length === 0) {
      throw new ServiceUnavailableException(
        'Authentication is temporarily unavailable.',
      );
    }

    if (
      !input ||
      typeof input.email !== 'string' ||
      input.email.trim().length === 0 ||
      input.email.length > 320 ||
      typeof input.password !== 'string' ||
      input.password.length === 0 ||
      input.password.length > 1_024
    ) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    let normalizedEmail: string;
    try {
      normalizedEmail = normalizeEmailAddress(input.email).emailNormalized;
    } catch {
      throw new UnauthorizedException('Invalid email or password.');
    }

    try {
      const accountCandidates = this.identifiers.deriveForLookup(
        normalizedEmail,
        'ACCOUNT',
      );
      const ipCandidates = this.identifiers.deriveForLookup(clientIp, 'IP');
      const user = await this.prisma.user.findUnique({
        where: { emailNormalized: normalizedEmail },
        select: {
          id: true,
          fullName: true,
          email: true,
          emailVerifiedAt: true,
          role: true,
          status: true,
          passwordHash: true,
          passwordChangeRequired: true,
        },
      });

      const passwordValid = user
        ? await this.passwordHasher.verify(
            input.password,
            user.passwordHash,
            signal,
          )
        : (await this.passwordHasher.hash(input.password, signal), false);

      if (!user || !passwordValid) {
        const result = await this.attempts.recordInvalidAttempt(
          [
            { identifierType: 'ACCOUNT', candidates: accountCandidates },
            { identifierType: 'IP', candidates: ipCandidates },
          ],
          randomUUID(),
        );
        if (result.delayMs > 0) {
          await this.loginDelay.wait(result.delayMs, signal);
        }
        throw new UnauthorizedException('Invalid email or password.');
      }

      if (signal?.aborted) {
        throw new ServiceUnavailableException(
          'Authentication is temporarily unavailable.',
        );
      }

      if (user.status !== 'ACTIVE') {
        throw new ForbiddenException(
          'Esta conta está temporariamente indisponível. Entre em contato com o suporte.',
        );
      }

      const session = createSession
        ? await this.sessions.create(user.id)
        : null;
      try {
        if (signal?.aborted) {
          throw new ServiceUnavailableException(
            'Authentication is temporarily unavailable.',
          );
        }
        await this.attempts.recordSuccessfulAttempt(
          [
            { identifierType: 'ACCOUNT', candidates: accountCandidates },
            { identifierType: 'IP', candidates: ipCandidates },
          ],
          randomUUID(),
        );
        if (signal?.aborted) {
          throw new ServiceUnavailableException(
            'Authentication is temporarily unavailable.',
          );
        }
      } catch (error) {
        if (session)
          await this.sessions.logout(session.sessionId).catch(() => false);
        throw error;
      }

      return {
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          emailVerifiedAt: user.emailVerifiedAt,
          role: user.role,
          status: user.status,
          passwordChangeRequired: user.passwordChangeRequired,
        },
        ...(session ? { session } : {}),
      };
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof ForbiddenException ||
        error instanceof ServiceUnavailableException
      ) {
        throw error;
      }
      if (error instanceof Argon2AdmissionUnavailableError) {
        throw new ServiceUnavailableException(
          'Authentication is temporarily unavailable.',
        );
      }
      throw new ServiceUnavailableException(
        'Authentication is temporarily unavailable.',
      );
    }
  }

  async changeInitialPassword(
    userId: string,
    currentPassword: unknown,
    newPassword: unknown,
  ): Promise<void> {
    if (
      typeof currentPassword !== 'string' ||
      currentPassword.length === 0 ||
      currentPassword.length > 1_024 ||
      typeof newPassword !== 'string' ||
      newPassword.length === 0 ||
      newPassword.length > 1_024
    ) {
      throw new BadRequestException('A valid new password is required.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        passwordHash: true,
        passwordChangeRequired: true,
        status: true,
      },
    });
    if (
      !user ||
      user.status !== 'ACTIVE' ||
      !user.passwordChangeRequired ||
      !(await this.passwordHasher.verify(currentPassword, user.passwordHash))
    ) {
      throw new UnauthorizedException(
        'Password change could not be completed.',
      );
    }
    if (await this.passwordHasher.verify(newPassword, user.passwordHash)) {
      throw new BadRequestException(
        'The new password must differ from the temporary password.',
      );
    }

    const passwordHash = await this.passwordHasher.hash(newPassword);
    const updated = await this.prisma.$transaction(async (transaction) => {
      const changed = await transaction.user.updateMany({
        where: {
          id: userId,
          passwordHash: user.passwordHash,
          passwordChangeRequired: true,
          status: 'ACTIVE',
        },
        data: { passwordHash, passwordChangeRequired: false },
      });
      if (changed.count !== 1) return false;

      const now = new Date();
      const revoked = await transaction.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now, revocationReason: 'PASSWORD_CHANGED' },
      });
      if (revoked.count > 0) {
        await transaction.sessionAuditEvent.create({
          data: {
            userId,
            action: 'SESSION_REVOKED',
            revocationReason: 'PASSWORD_CHANGED',
            affectedSessionCount: revoked.count,
            occurredAt: now,
          },
        });
      }
      return true;
    });
    if (!updated) {
      throw new ConflictException(
        'The account password has already been changed.',
      );
    }
  }

  async verifyBlockedAccountCredentials(
    input: BlockReviewCredentialInput,
    clientIp: string,
  ): Promise<string | null> {
    if (
      !input ||
      typeof input.email !== 'string' ||
      input.email.trim().length === 0 ||
      input.email.length > 320 ||
      typeof input.password !== 'string' ||
      input.password.length === 0 ||
      input.password.length > 1_024
    ) {
      return null;
    }
    if (typeof clientIp !== 'string' || clientIp.length === 0) {
      throw new ServiceUnavailableException(
        'Account review is temporarily unavailable.',
      );
    }

    let normalizedEmail: string;
    try {
      normalizedEmail = normalizeEmailAddress(input.email).emailNormalized;
    } catch {
      return null;
    }

    try {
      const accountCandidates = this.identifiers.deriveForLookup(
        normalizedEmail,
        'ACCOUNT',
      );
      const ipCandidates = this.identifiers.deriveForLookup(clientIp, 'IP');
      const user = await this.prisma.user.findUnique({
        where: { emailNormalized: normalizedEmail },
        select: {
          id: true,
          role: true,
          status: true,
          passwordHash: true,
        },
      });
      const passwordValid = user
        ? await this.passwordHasher.verify(input.password, user.passwordHash)
        : (await this.passwordHasher.hash(input.password), false);

      if (user?.role === 'CLIENT' || user?.role === 'PROVIDER') {
        if (passwordValid && user.status === 'ADMIN_BLOCKED') {
          await this.attempts.recordSuccessfulAttempt(
            [
              { identifierType: 'ACCOUNT', candidates: accountCandidates },
              { identifierType: 'IP', candidates: ipCandidates },
            ],
            randomUUID(),
          );
          return user.id;
        }
        if (!passwordValid) {
          const result = await this.attempts.recordInvalidAttempt(
            [
              { identifierType: 'ACCOUNT', candidates: accountCandidates },
              { identifierType: 'IP', candidates: ipCandidates },
            ],
            randomUUID(),
          );
          if (result.delayMs > 0) await this.loginDelay.wait(result.delayMs);
        }
      } else if (!user) {
        const result = await this.attempts.recordInvalidAttempt(
          [
            { identifierType: 'ACCOUNT', candidates: accountCandidates },
            { identifierType: 'IP', candidates: ipCandidates },
          ],
          randomUUID(),
        );
        if (result.delayMs > 0) await this.loginDelay.wait(result.delayMs);
      }
      return null;
    } catch (error) {
      if (error instanceof Argon2AdmissionUnavailableError) {
        throw new ServiceUnavailableException(
          'Account review is temporarily unavailable.',
        );
      }
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException(
        'Account review is temporarily unavailable.',
      );
    }
  }
}
