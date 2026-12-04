import argon2 from 'argon2';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PASSWORD_HASH_OPTIONS } from './password-hash-options.js';
import { Argon2AdmissionService } from './argon2-admission.service.js';
import { PasswordHasherService } from './password-hasher.service.js';

describe('PasswordHasherService', () => {
  const forwardedSignals: Array<AbortSignal | undefined> = [];
  const run = vi.fn(
    async <T>(operation: () => Promise<T>, signal?: AbortSignal) => {
      forwardedSignals.push(signal);
      return operation();
    },
  );
  const admission = { run } as unknown as Argon2AdmissionService;
  const service = new PasswordHasherService(admission);
  const password = 'synthetic-password-for-unit-tests';
  let encodedHash: string;

  beforeAll(async () => {
    encodedHash = await service.hash(password);
  });

  it('generates an Argon2id hash with the approved baseline parameters', () => {
    expect(encodedHash).toMatch(
      /^\$argon2id\$v=19\$(?=[^$]*m=19456)(?=[^$]*t=2)(?=[^$]*p=1)[^$]+\$/,
    );
    expect(PASSWORD_HASH_OPTIONS).toMatchObject({
      memoryCost: 19 * 1024,
      timeCost: 2,
      parallelism: 1,
    });
  });

  it('verifies the original password', async () => {
    await expect(service.verify(password, encodedHash)).resolves.toBe(true);
  });

  it('forwards request cancellation to global admission for hash and verify', async () => {
    const controller = new AbortController();
    run.mockClear();
    forwardedSignals.length = 0;

    const anotherHash = await service.hash(
      'another-synthetic-password',
      controller.signal,
    );
    await service.verify(password, anotherHash, controller.signal);

    expect(run).toHaveBeenCalledTimes(2);
    expect(forwardedSignals).toEqual([controller.signal, controller.signal]);
  });

  it('rejects an incorrect password', async () => {
    await expect(
      service.verify('a-different-password', encodedHash),
    ).resolves.toBe(false);
  });

  it('generates a fresh salt for each hash', async () => {
    const anotherHash = await service.hash(password);

    expect(anotherHash).not.toBe(encodedHash);
    await expect(service.verify(password, anotherHash)).resolves.toBe(true);
  });

  it('reports that a hash using the current parameters does not need rehashing', () => {
    expect(service.needsRehash(encodedHash)).toBe(false);
  });

  it('requests rehashing when the stored Argon2id parameters are outdated', async () => {
    const outdatedHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 8 * 1024,
      timeCost: 1,
      parallelism: 1,
    });

    expect(service.needsRehash(outdatedHash)).toBe(true);
  });

  it('requests rehashing when the stored hash uses another Argon2 variant', async () => {
    const legacyHash = await argon2.hash(password, {
      type: argon2.argon2i,
      memoryCost: 19 * 1024,
      timeCost: 2,
      parallelism: 1,
    });

    expect(service.needsRehash(legacyHash)).toBe(true);
  });

  it('rejects an empty password before hashing or verification', async () => {
    await expect(service.hash('')).rejects.toThrow(TypeError);
    await expect(service.verify('', encodedHash)).rejects.toThrow(TypeError);
  });

  it('rejects an empty encoded hash', async () => {
    await expect(service.verify(password, '')).rejects.toThrow(TypeError);
    expect(() => service.needsRehash('')).toThrow(TypeError);
  });
});
