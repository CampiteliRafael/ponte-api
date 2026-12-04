import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { normalizeEmailAddress } from '../users/email-address.js';
import { normalizeIpAddress } from './client-ip.js';

export type AuthIdentifierPurpose = 'ACCOUNT' | 'IP';

export interface VersionedAuthIdentifier {
  version: string;
  digest: string;
}

export interface AuthIdentifierLookupCandidates {
  active: VersionedAuthIdentifier;
  previous?: VersionedAuthIdentifier;
}

interface HmacKey {
  version: string;
  secret: Buffer;
}

interface HmacKeyring {
  active: HmacKey;
  previous?: HmacKey;
}

const ACTIVE_VERSION_ENV = 'AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION';
const ACTIVE_KEY_ENV = 'AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64';
const PREVIOUS_VERSION_ENV = 'AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION';
const PREVIOUS_KEY_ENV = 'AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64';
const MINIMUM_SECRET_BYTES = 32;
const DERIVED_KEY_BYTES = 32;
// Stable cryptographic protocol namespace; do not rename with product branding.
const HKDF_SALT = Buffer.from('juntosefaz/auth-identifiers/hkdf-salt/v1');

export class AuthIdentifierConfigurationError extends Error {
  constructor() {
    super('Authentication identifier key configuration is invalid.');
    this.name = 'AuthIdentifierConfigurationError';
  }
}

function readVersion(value: string | undefined): string {
  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value)
  ) {
    throw new AuthIdentifierConfigurationError();
  }

  return value;
}

function readSecret(value: string | undefined): Buffer {
  if (
    typeof value !== 'string' ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      value,
    )
  ) {
    throw new AuthIdentifierConfigurationError();
  }

  const secret = Buffer.from(value, 'base64');

  if (
    secret.length < MINIMUM_SECRET_BYTES ||
    secret.toString('base64') !== value
  ) {
    throw new AuthIdentifierConfigurationError();
  }

  return secret;
}

function readKeyring(environment: NodeJS.ProcessEnv): HmacKeyring {
  const active = {
    version: readVersion(environment[ACTIVE_VERSION_ENV]),
    secret: readSecret(environment[ACTIVE_KEY_ENV]),
  };

  const previousVersion = environment[PREVIOUS_VERSION_ENV];
  const previousSecret = environment[PREVIOUS_KEY_ENV];

  if (
    (previousVersion === undefined || previousVersion.length === 0) !==
    (previousSecret === undefined || previousSecret.length === 0)
  ) {
    throw new AuthIdentifierConfigurationError();
  }

  if (
    previousVersion === undefined ||
    previousVersion.length === 0 ||
    previousSecret === undefined ||
    previousSecret.length === 0
  ) {
    return { active };
  }

  const previous = {
    version: readVersion(previousVersion),
    secret: readSecret(previousSecret),
  };

  if (
    previous.version === active.version ||
    (previous.secret.length === active.secret.length &&
      timingSafeEqual(previous.secret, active.secret))
  ) {
    throw new AuthIdentifierConfigurationError();
  }

  return { active, previous };
}

function deriveDigest(
  value: string,
  purpose: AuthIdentifierPurpose,
  key: HmacKey,
): VersionedAuthIdentifier {
  const info = Buffer.from(
    `juntosefaz/auth-identifiers/${key.version}/${purpose.toLowerCase()}`,
  );
  const derivedKey = Buffer.from(
    hkdfSync('sha256', key.secret, HKDF_SALT, info, DERIVED_KEY_BYTES),
  );
  const digest = createHmac('sha256', derivedKey)
    .update(value, 'utf8')
    .digest('hex');

  return { version: key.version, digest };
}

@Injectable()
export class AuthIdentifierService {
  private keyring?: HmacKeyring;

  /**
   * Returns the identifier eligible for new writes. The previous key is never
   * exposed by this method, preventing callers from writing under an old key.
   */
  deriveForWrite(
    value: string,
    purpose: AuthIdentifierPurpose,
  ): VersionedAuthIdentifier {
    this.assertInput(value, purpose);

    const normalizedValue = this.normalizeValue(value, purpose);

    return deriveDigest(normalizedValue, purpose, this.getKeyring().active);
  }

  /**
   * Returns active and previous identifiers for compatibility lookups.
   * Callers must use the active identifier for all new writes.
   */
  deriveForLookup(
    value: string,
    purpose: AuthIdentifierPurpose,
  ): AuthIdentifierLookupCandidates {
    this.assertInput(value, purpose);
    const keyring = this.getKeyring();
    const normalizedValue = this.normalizeValue(value, purpose);

    return {
      active: deriveDigest(normalizedValue, purpose, keyring.active),
      ...(keyring.previous
        ? {
            previous: deriveDigest(normalizedValue, purpose, keyring.previous),
          }
        : {}),
    };
  }

  private normalizeValue(
    value: string,
    purpose: AuthIdentifierPurpose,
  ): string {
    return purpose === 'ACCOUNT'
      ? normalizeEmailAddress(value).emailNormalized
      : normalizeIpAddress(value);
  }

  private getKeyring(): HmacKeyring {
    if (!this.keyring) {
      this.keyring = readKeyring(process.env);
    }

    return this.keyring;
  }

  private assertInput(value: string, purpose: AuthIdentifierPurpose): void {
    if (
      typeof value !== 'string' ||
      value.length === 0 ||
      (purpose !== 'ACCOUNT' && purpose !== 'IP')
    ) {
      throw new TypeError(
        'A valid authentication identifier input is required.',
      );
    }
  }
}
