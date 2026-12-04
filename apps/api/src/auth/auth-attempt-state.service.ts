import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { AuthIdentifierLookupCandidates } from './auth-identifier.service.js';
import { AuthAttemptTransactionService } from './auth-attempt-transaction.service.js';
import type { AuthAttemptLockIdentifier } from './auth-attempt-transaction.service.js';

export interface AuthAttemptIdentity {
  identifierType: 'ACCOUNT' | 'IP';
  candidates: AuthIdentifierLookupCandidates;
}

export interface InvalidAuthAttemptResult {
  penaltyActive: boolean;
  penaltyUntil: Date | null;
  delayMs: number;
}

const PROGRESSION: ReadonlyArray<{ failures: number; penaltyMs: number }> = [
  { failures: 5, penaltyMs: 60_000 },
  { failures: 7, penaltyMs: 5 * 60_000 },
  { failures: 10, penaltyMs: 15 * 60_000 },
  { failures: 12, penaltyMs: 30 * 60_000 },
  { failures: 15, penaltyMs: 60 * 60_000 },
  { failures: 15, penaltyMs: 120 * 60_000 },
];
const WINDOW_MS = 15 * 60_000;
const RESET_MS = 24 * 60 * 60_000;
const DELAY_RESET_MS = 15 * 60_000;

function lockIdentifiers(
  identities: readonly AuthAttemptIdentity[],
): AuthAttemptLockIdentifier[] {
  return identities.flatMap(({ identifierType, candidates }) => [
    {
      identifierType,
      version: candidates.active.version,
      digest: candidates.active.digest,
    },
    ...(candidates.previous
      ? [
          {
            identifierType,
            version: candidates.previous.version,
            digest: candidates.previous.digest,
          },
        ]
      : []),
  ]);
}

@Injectable()
export class AuthAttemptStateService {
  constructor(private readonly transactions: AuthAttemptTransactionService) {}

  async recordSuccessfulAttempt(
    identities: readonly AuthAttemptIdentity[],
    attemptId: string,
    now = new Date(),
  ): Promise<void> {
    if (
      identities.length !== 2 ||
      new Set(identities.map((identity) => identity.identifierType)).size !==
        2 ||
      !identities.some((identity) => identity.identifierType === 'ACCOUNT') ||
      !identities.some((identity) => identity.identifierType === 'IP')
    ) {
      throw new TypeError(
        'Account and IP authentication identities are required.',
      );
    }

    await this.transactions.runWithIdentifierLocks(
      lockIdentifiers(identities),
      async (transaction) => {
        for (const { identifierType, candidates } of identities) {
          const activeWhere = {
            identifierType,
            identifierVersion: candidates.active.version,
            identifierDigest: candidates.active.digest,
          };
          let state = await transaction.authAttemptState.findUnique({
            where: {
              identifierType_identifierVersion_identifierDigest: activeWhere,
            },
          });
          const previous = candidates.previous
            ? await transaction.authAttemptState.findUnique({
                where: {
                  identifierType_identifierVersion_identifierDigest: {
                    identifierType,
                    identifierVersion: candidates.previous.version,
                    identifierDigest: candidates.previous.digest,
                  },
                },
              })
            : null;

          if (!state && previous) {
            state = await transaction.authAttemptState.update({
              where: { id: previous.id },
              data: {
                identifierVersion: candidates.active.version,
                identifierDigest: candidates.active.digest,
              },
            });
            await transaction.securityAlert.updateMany({
              where: {
                identifierType,
                identifierVersion: candidates.previous!.version,
                identifierDigest: candidates.previous!.digest,
              },
              data: {
                identifierVersion: candidates.active.version,
                identifierDigest: candidates.active.digest,
              },
            });
          } else if (state && previous) {
            await this.mergePreviousState(transaction, state, previous);
            state = await transaction.authAttemptState.findUniqueOrThrow({
              where: { id: state.id },
            });
          }

          if (!state) {
            state = await transaction.authAttemptState.create({
              data: activeWhere,
            });
          }

          await transaction.authAttemptEvent.create({
            data: {
              attemptId,
              stateId: state.id,
              outcome: 'SUCCESS',
              occurredAt: now,
            },
          });
        }
      },
    );
  }

  async recordInvalidAttempt(
    identities: readonly AuthAttemptIdentity[],
    attemptId: string,
    now = new Date(),
  ): Promise<InvalidAuthAttemptResult> {
    if (
      identities.length !== 2 ||
      new Set(identities.map((identity) => identity.identifierType)).size !==
        2 ||
      !identities.some((identity) => identity.identifierType === 'ACCOUNT') ||
      !identities.some((identity) => identity.identifierType === 'IP')
    ) {
      throw new TypeError(
        'Account and IP authentication identities are required.',
      );
    }

    return this.transactions.runWithIdentifierLocks(
      lockIdentifiers(identities),
      async (transaction) => {
        const results = await Promise.all(
          identities.map((identity) =>
            this.recordForIdentity(transaction, identity, attemptId, now),
          ),
        );

        const activePenalties = results.filter(
          (result) => result.penaltyUntil && result.penaltyUntil > now,
        );
        const penaltyUntil = activePenalties.reduce<Date | null>(
          (latest, result) =>
            !latest || result.penaltyUntil! > latest
              ? result.penaltyUntil
              : latest,
          null,
        );

        return {
          penaltyActive: activePenalties.length > 0,
          penaltyUntil,
          delayMs: Math.max(0, ...results.map((result) => result.delayMs)),
        };
      },
    );
  }

  private async recordForIdentity(
    transaction: Prisma.TransactionClient,
    identity: AuthAttemptIdentity,
    attemptId: string,
    now: Date,
  ): Promise<{ penaltyUntil: Date | null; delayMs: number }> {
    const { identifierType, candidates } = identity;
    const activeWhere = {
      identifierType,
      identifierVersion: candidates.active.version,
      identifierDigest: candidates.active.digest,
    };
    const previousWhere = candidates.previous
      ? {
          identifierType,
          identifierVersion: candidates.previous.version,
          identifierDigest: candidates.previous.digest,
        }
      : undefined;

    let state = await transaction.authAttemptState.findUnique({
      where: { identifierType_identifierVersion_identifierDigest: activeWhere },
    });
    const previous = previousWhere
      ? await transaction.authAttemptState.findUnique({
          where: {
            identifierType_identifierVersion_identifierDigest: previousWhere,
          },
        })
      : null;

    if (!state && previous) {
      state = await transaction.authAttemptState.update({
        where: { id: previous.id },
        data: {
          identifierVersion: candidates.active.version,
          identifierDigest: candidates.active.digest,
        },
      });
      await transaction.securityAlert.updateMany({
        where: {
          identifierType,
          identifierVersion: candidates.previous!.version,
          identifierDigest: candidates.previous!.digest,
        },
        data: {
          identifierVersion: candidates.active.version,
          identifierDigest: candidates.active.digest,
        },
      });
    } else if (state && previous) {
      await this.mergePreviousState(transaction, state, previous);
      state = await transaction.authAttemptState.findUniqueOrThrow({
        where: { id: state.id },
      });
    }

    if (!state) {
      state = await transaction.authAttemptState.create({
        data: activeWhere,
      });
    }

    const penaltyWasActive = Boolean(
      state.penaltyUntil && state.penaltyUntil > now,
    );
    const lastFailure = state.lastFailureAt;
    const resetProgression =
      lastFailure !== null && now.getTime() - lastFailure.getTime() >= RESET_MS;
    const progressionLevel = resetProgression ? 0 : state.progressionLevel;
    const delayLastFailure = state.delayLastFailureAt;
    const resetDelay =
      !delayLastFailure ||
      now.getTime() - delayLastFailure.getTime() >= DELAY_RESET_MS;
    const delayFailureCount = penaltyWasActive
      ? resetDelay
        ? 1
        : state.delayFailureCount + 1
      : state.delayFailureCount;

    const event = await transaction.authAttemptEvent.create({
      data: {
        attemptId,
        stateId: state.id,
        outcome: 'INVALID_CREDENTIALS',
        occurredAt: now,
      },
    });

    const alert5Count = await transaction.authAttemptEvent.count({
      where: {
        stateId: state.id,
        outcome: 'INVALID_CREDENTIALS',
        occurredAt: { gte: new Date(now.getTime() - 5 * 60_000), lte: now },
      },
    });
    const alert15Count = await transaction.authAttemptEvent.count({
      where: {
        stateId: state.id,
        outcome: 'INVALID_CREDENTIALS',
        occurredAt: { gte: new Date(now.getTime() - 15 * 60_000), lte: now },
      },
    });

    if (alert5Count === 5) {
      await transaction.securityAlert.create({
        data: {
          identifierType,
          identifierVersion: candidates.active.version,
          identifierDigest: candidates.active.digest,
          alertType: 'FAILED_LOGIN_5_IN_5_MINUTES',
          priority: 'STANDARD',
          triggerEventId: event.id,
          windowStartedAt: new Date(now.getTime() - 5 * 60_000),
          windowEndedAt: now,
          failedAttemptCount: alert5Count,
          triggeredAt: now,
        },
      });
    }
    if (alert15Count === 10) {
      await transaction.securityAlert.create({
        data: {
          identifierType,
          identifierVersion: candidates.active.version,
          identifierDigest: candidates.active.digest,
          alertType: 'FAILED_LOGIN_10_IN_15_MINUTES',
          priority: 'HIGH',
          triggerEventId: event.id,
          windowStartedAt: new Date(now.getTime() - 15 * 60_000),
          windowEndedAt: now,
          failedAttemptCount: alert15Count,
          triggeredAt: now,
        },
      });
    }

    let penaltyUntil = state.penaltyUntil;
    let nextProgressionLevel = progressionLevel;
    if (!penaltyWasActive) {
      const rollingWindowStart = new Date(now.getTime() - WINDOW_MS);
      const cycleStart =
        state.penaltyUntil && state.penaltyUntil > rollingWindowStart
          ? state.penaltyUntil
          : rollingWindowStart;
      const cycleCount = await transaction.authAttemptEvent.count({
        where: {
          stateId: state.id,
          outcome: 'INVALID_CREDENTIALS',
          occurredAt: { gt: cycleStart, lte: now },
        },
      });
      const threshold =
        PROGRESSION[Math.min(progressionLevel, PROGRESSION.length - 1)];
      if (cycleCount >= threshold.failures) {
        penaltyUntil = new Date(now.getTime() + threshold.penaltyMs);
        nextProgressionLevel = progressionLevel + 1;
      }
    }

    await transaction.authAttemptState.update({
      where: { id: state.id },
      data: {
        lastFailureAt: now,
        progressionLevel: nextProgressionLevel,
        penaltyUntil,
        ...(penaltyWasActive
          ? {
              delayFailureCount,
              delayLastFailureAt: now,
            }
          : {}),
      },
    });

    const delayMs = penaltyWasActive
      ? Math.min(2_000, 250 * 2 ** Math.min(delayFailureCount - 1, 3))
      : 0;

    return { penaltyUntil, delayMs };
  }

  private async mergePreviousState(
    transaction: Prisma.TransactionClient,
    active: {
      id: string;
      identifierType: 'ACCOUNT' | 'IP';
      identifierVersion: string;
      identifierDigest: string;
      progressionLevel: number;
      lastFailureAt: Date | null;
      penaltyUntil: Date | null;
      delayFailureCount: number;
      delayLastFailureAt: Date | null;
    },
    previous: {
      id: string;
      identifierType: 'ACCOUNT' | 'IP';
      identifierVersion: string;
      identifierDigest: string;
      progressionLevel: number;
      lastFailureAt: Date | null;
      penaltyUntil: Date | null;
      delayFailureCount: number;
      delayLastFailureAt: Date | null;
    },
  ): Promise<void> {
    const previousEvents = await transaction.authAttemptEvent.findMany({
      where: { stateId: previous.id },
      select: { id: true, attemptId: true },
    });

    for (const event of previousEvents) {
      const duplicate = await transaction.authAttemptEvent.findFirst({
        where: { stateId: active.id, attemptId: event.attemptId },
        select: { id: true },
      });
      if (duplicate) {
        await transaction.authAttemptEvent.delete({ where: { id: event.id } });
      } else {
        await transaction.authAttemptEvent.update({
          where: { id: event.id },
          data: { stateId: active.id },
        });
      }
    }

    const previousAlerts = await transaction.securityAlert.findMany({
      where: {
        identifierType: previous.identifierType,
        identifierVersion: previous.identifierVersion,
        identifierDigest: previous.identifierDigest,
      },
      select: { id: true, triggerEventId: true, alertType: true },
    });

    for (const alert of previousAlerts) {
      const duplicate = await transaction.securityAlert.findFirst({
        where: {
          identifierType: active.identifierType,
          identifierVersion: active.identifierVersion,
          identifierDigest: active.identifierDigest,
          triggerEventId: alert.triggerEventId,
          alertType: alert.alertType,
        },
        select: { id: true },
      });
      if (duplicate) {
        await transaction.securityAlert.delete({ where: { id: alert.id } });
      } else {
        await transaction.securityAlert.update({
          where: { id: alert.id },
          data: {
            identifierVersion: active.identifierVersion,
            identifierDigest: active.identifierDigest,
          },
        });
      }
    }

    await transaction.authAttemptState.update({
      where: { id: active.id },
      data: {
        progressionLevel: Math.max(
          active.progressionLevel,
          previous.progressionLevel,
        ),
        lastFailureAt:
          active.lastFailureAt && previous.lastFailureAt
            ? active.lastFailureAt > previous.lastFailureAt
              ? active.lastFailureAt
              : previous.lastFailureAt
            : (active.lastFailureAt ?? previous.lastFailureAt),
        penaltyUntil:
          active.penaltyUntil && previous.penaltyUntil
            ? active.penaltyUntil > previous.penaltyUntil
              ? active.penaltyUntil
              : previous.penaltyUntil
            : (active.penaltyUntil ?? previous.penaltyUntil),
        delayFailureCount: Math.max(
          active.delayFailureCount,
          previous.delayFailureCount,
        ),
        delayLastFailureAt:
          active.delayLastFailureAt && previous.delayLastFailureAt
            ? active.delayLastFailureAt > previous.delayLastFailureAt
              ? active.delayLastFailureAt
              : previous.delayLastFailureAt
            : (active.delayLastFailureAt ?? previous.delayLastFailureAt),
      },
    });
    await transaction.authAttemptState.delete({ where: { id: previous.id } });
  }
}
