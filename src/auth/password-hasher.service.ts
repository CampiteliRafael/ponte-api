import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';
import { Argon2AdmissionService } from './argon2-admission.service.js';
import { PASSWORD_HASH_OPTIONS } from './password-hash-options.js';

@Injectable()
export class PasswordHasherService {
  constructor(private readonly admission: Argon2AdmissionService) {}

  async hash(password: string, signal?: AbortSignal): Promise<string> {
    this.assertPassword(password);

    return this.admission.run(
      () => argon2.hash(password, PASSWORD_HASH_OPTIONS),
      signal,
    );
  }

  async verify(
    password: string,
    encodedHash: string,
    signal?: AbortSignal,
  ): Promise<boolean> {
    this.assertPassword(password);

    if (typeof encodedHash !== 'string' || encodedHash.length === 0) {
      throw new TypeError('A non-empty encoded password hash is required.');
    }

    return this.admission.run(
      () => argon2.verify(encodedHash, password),
      signal,
    );
  }

  needsRehash(encodedHash: string): boolean {
    if (typeof encodedHash !== 'string' || encodedHash.length === 0) {
      throw new TypeError('A non-empty encoded password hash is required.');
    }

    // node-argon2 compares version and cost parameters, but not the Argon2 variant.
    // A hash produced with Argon2i/Argon2d must be migrated to the approved Argon2id.
    return (
      !encodedHash.startsWith('$argon2id$') ||
      argon2.needsRehash(encodedHash, PASSWORD_HASH_OPTIONS)
    );
  }

  private assertPassword(password: string): void {
    if (typeof password !== 'string' || password.length === 0) {
      throw new TypeError('A non-empty password is required.');
    }
  }
}
