import {
  Injectable,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';

const MAX_PENDING_RESPONSES = 32;
const MAX_DELAY_MS = 2_000;
const MAX_WAIT_MS = 3_000;

export class LoginDelayCapacityExceededError extends ServiceUnavailableException {
  constructor() {
    super('Authentication is temporarily unavailable.');
    this.name = 'LoginDelayCapacityExceededError';
  }
}

export class LoginDelayCancelledError extends Error {
  constructor() {
    super('The authentication request was cancelled.');
    this.name = 'LoginDelayCancelledError';
  }
}

export class LoginDelayTimeoutError extends Error {
  constructor() {
    super('The authentication response delay timed out.');
    this.name = 'LoginDelayTimeoutError';
  }
}

@Injectable()
export class ProgressiveLoginDelayService implements OnModuleDestroy {
  private readonly pending = new Map<symbol, (error: Error) => void>();

  get pendingCount(): number {
    return this.pending.size;
  }

  onModuleDestroy(): void {
    for (const cancel of this.pending.values()) {
      cancel(new LoginDelayCancelledError());
    }
  }

  wait(delayMs: number, signal?: AbortSignal): Promise<void> {
    if (!Number.isInteger(delayMs) || delayMs < 1 || delayMs > MAX_DELAY_MS) {
      throw new TypeError('A valid progressive login delay is required.');
    }

    if (signal?.aborted) {
      return Promise.reject(new LoginDelayCancelledError());
    }

    if (this.pending.size >= MAX_PENDING_RESPONSES) {
      throw new LoginDelayCapacityExceededError();
    }

    const id = Symbol('pending-login-delay');

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const timeoutTimer = setTimeout(
        () => finish(new LoginDelayTimeoutError()),
        MAX_WAIT_MS,
      );
      const delayTimer = setTimeout(() => finish(), delayMs);

      const cleanup = (): void => {
        clearTimeout(delayTimer);
        clearTimeout(timeoutTimer);
        signal?.removeEventListener('abort', onAbort);
        this.pending.delete(id);
      };

      const finish = (error?: Error): void => {
        if (settled) return;
        settled = true;
        cleanup();
        if (error) reject(error);
        else resolve();
      };

      const onAbort = (): void => finish(new LoginDelayCancelledError());

      this.pending.set(id, finish);
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) onAbort();
    });
  }
}
