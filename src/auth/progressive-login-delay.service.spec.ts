import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LoginDelayCancelledError,
  LoginDelayCapacityExceededError,
  ProgressiveLoginDelayService,
} from './progressive-login-delay.service.js';

describe('ProgressiveLoginDelayService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits asynchronously for the requested delay and releases capacity', async () => {
    vi.useFakeTimers();
    const service = new ProgressiveLoginDelayService();
    const pending = service.wait(250);

    expect(service.pendingCount).toBe(1);

    await vi.advanceTimersByTimeAsync(249);
    expect(service.pendingCount).toBe(1);

    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toBeUndefined();
    expect(service.pendingCount).toBe(0);
  });

  it('rejects a 33rd pending response without queuing it', async () => {
    vi.useFakeTimers();
    const service = new ProgressiveLoginDelayService();
    const pending = Array.from({ length: 32 }, () => service.wait(2_000));

    expect(service.pendingCount).toBe(32);
    try {
      service.wait(250);
      throw new Error('Expected capacity rejection.');
    } catch (error) {
      expect(error).toBeInstanceOf(LoginDelayCapacityExceededError);
      expect((error as LoginDelayCapacityExceededError).getStatus()).toBe(503);
    }

    await vi.advanceTimersByTimeAsync(2_000);
    await Promise.all(pending);
    expect(service.pendingCount).toBe(0);
  });

  it('cancels immediately and releases the pending position', async () => {
    vi.useFakeTimers();
    const service = new ProgressiveLoginDelayService();
    const controller = new AbortController();
    const pending = service.wait(2_000, controller.signal);

    controller.abort();

    await expect(pending).rejects.toBeInstanceOf(LoginDelayCancelledError);
    expect(service.pendingCount).toBe(0);
    const next = service.wait(250);
    await vi.advanceTimersByTimeAsync(250);
    await expect(next).resolves.toBeUndefined();
  });

  it('rejects an already cancelled request without reserving capacity', async () => {
    const service = new ProgressiveLoginDelayService();
    const controller = new AbortController();
    controller.abort();

    await expect(service.wait(250, controller.signal)).rejects.toBeInstanceOf(
      LoginDelayCancelledError,
    );
    expect(service.pendingCount).toBe(0);
  });

  it('handles abort between the initial check and listener registration', async () => {
    const service = new ProgressiveLoginDelayService();
    let aborted = false;
    const signal = {
      get aborted() {
        return aborted;
      },
      addEventListener: vi.fn(() => {
        aborted = true;
      }),
      removeEventListener: vi.fn(),
    } as unknown as AbortSignal;

    await expect(service.wait(250, signal)).rejects.toBeInstanceOf(
      LoginDelayCancelledError,
    );
    expect(service.pendingCount).toBe(0);
    expect(signal.removeEventListener).toHaveBeenCalledOnce();
  });

  it('rejects unsupported delay values', () => {
    const service = new ProgressiveLoginDelayService();

    expect(() => service.wait(0)).toThrow(TypeError);
    expect(() => service.wait(2_001)).toThrow(TypeError);
    expect(() => service.wait(250.5)).toThrow(TypeError);
  });

  it('releases every pending position during module shutdown', async () => {
    vi.useFakeTimers();
    const service = new ProgressiveLoginDelayService();
    const pending = service.wait(2_000);

    service.onModuleDestroy();

    await expect(pending).rejects.toBeInstanceOf(LoginDelayCancelledError);
    expect(service.pendingCount).toBe(0);
  });
});
