import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export class InvalidEmailVerificationTokenError extends Error {
  constructor() {
    super('The email verification token is invalid or expired.');
    this.name = 'InvalidEmailVerificationTokenError';
  }
}

export class UserNotFoundForVerificationError extends Error {
  constructor() {
    super('The account does not exist.');
    this.name = 'UserNotFoundForVerificationError';
  }
}

export class EmailAlreadyVerifiedError extends Error {
  constructor() {
    super('The email address is already verified.');
    this.name = 'EmailAlreadyVerifiedError';
  }
}

export function hashEmailVerificationToken(token: string): string {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) {
    throw new InvalidEmailVerificationTokenError();
  }

  return createHash('sha256').update(token, 'utf8').digest('hex');
}

@Injectable()
export class EmailVerificationService {
  constructor(private readonly prisma: PrismaService) {}

  async issueToken(
    userId: string,
  ): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashEmailVerificationToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS);

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id"
        FROM "users"
        WHERE "id" = ${userId}::uuid
        FOR UPDATE
      `;

      const user = await transaction.user.findUnique({
        where: { id: userId },
        select: { id: true, emailVerifiedAt: true },
      });

      if (!user) throw new UserNotFoundForVerificationError();
      if (user.emailVerifiedAt) throw new EmailAlreadyVerifiedError();

      await transaction.emailVerificationToken.updateMany({
        where: {
          userId,
          usedAt: null,
          invalidatedAt: null,
        },
        data: { invalidatedAt: now },
      });

      await transaction.emailVerificationToken.create({
        data: {
          userId,
          tokenHash,
          expiresAt,
        },
      });

      return { token, expiresAt };
    });
  }

  async verifyToken(token: string): Promise<{
    userId: string;
    emailVerifiedAt: Date;
  }> {
    const tokenHash = hashEmailVerificationToken(token);
    const now = new Date();

    return this.prisma.$transaction(async (transaction) => {
      const candidate = await transaction.emailVerificationToken.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true },
      });

      if (!candidate) throw new InvalidEmailVerificationTokenError();

      await transaction.$queryRaw`
        SELECT "id"
        FROM "users"
        WHERE "id" = ${candidate.userId}::uuid
        FOR UPDATE
      `;

      const consumed = await transaction.emailVerificationToken.updateMany({
        where: {
          id: candidate.id,
          usedAt: null,
          invalidatedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (consumed.count !== 1) {
        throw new InvalidEmailVerificationTokenError();
      }

      const verified = await transaction.user.updateMany({
        where: {
          id: candidate.userId,
          emailVerifiedAt: null,
        },
        data: { emailVerifiedAt: now },
      });

      if (verified.count !== 1) {
        throw new InvalidEmailVerificationTokenError();
      }

      await transaction.emailVerificationToken.updateMany({
        where: {
          userId: candidate.userId,
          id: { not: candidate.id },
          usedAt: null,
          invalidatedAt: null,
        },
        data: { invalidatedAt: now },
      });

      return { userId: candidate.userId, emailVerifiedAt: now };
    });
  }
}
