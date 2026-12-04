export function normalizeEmailAddress(email: string): {
  email: string;
  emailNormalized: string;
} {
  if (typeof email !== 'string' || email.trim().length === 0) {
    throw new TypeError('A non-empty email address is required.');
  }

  const trimmedEmail = email.trim();

  return {
    email: trimmedEmail,
    emailNormalized: trimmedEmail.toLowerCase(),
  };
}
