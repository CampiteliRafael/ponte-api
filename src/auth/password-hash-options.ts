import argon2 from 'argon2';

/**
 * Baseline approved in ADR-0012 for password hashing.
 * Memory is expressed in KiB by node-argon2.
 */
export const PASSWORD_HASH_OPTIONS = Object.freeze({
  type: argon2.argon2id,
  memoryCost: 19 * 1024,
  timeCost: 2,
  parallelism: 1,
});
