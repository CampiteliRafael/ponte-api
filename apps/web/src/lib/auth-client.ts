export type AuthUserRole = 'CLIENT' | 'PROVIDER' | 'ADMIN' | 'SUPER_ADMIN';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  emailVerifiedAt: string | null;
  role: AuthUserRole;
  passwordChangeRequired?: boolean;
}

export interface ClientRegistration {
  role: 'CLIENT';
  fullName: string;
  email: string;
  password: string;
  phone?: string | null;
}

export type ProviderServiceCategory =
  | 'TECHNOLOGY'
  | 'HOME_REPAIRS'
  | 'CLEANING_MAINTENANCE'
  | 'DESIGN_COMMUNICATION'
  | 'LESSONS_CONSULTING'
  | 'OTHER';

export interface ProviderRegistration {
  role: 'PROVIDER';
  fullName: string;
  email: string;
  password: string;
  professionalName: string;
  servicesDescription: string;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  serviceCategories?: ProviderServiceCategory[];
  serviceModes?: Array<'IN_PERSON' | 'REMOTE'>;
}

export type RegistrationInput = ClientRegistration | ProviderRegistration;

export class AuthApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'AuthApiError';
  }
}

function apiUrl(path: string): string {
  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new TypeError(
      'Authentication API paths must be relative to this origin.',
    );
  }
  return `/api${path}`;
}

async function readResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => null)) as {
    message?: string | string[];
  } | null;
  if (!response.ok) {
    const message = Array.isArray(payload?.message)
      ? payload.message.join(', ')
      : payload?.message;
    throw new AuthApiError(
      message ?? 'A solicitação não pôde ser concluída.',
      response.status,
    );
  }
  return payload as T;
}

async function getCsrfToken(): Promise<string> {
  const response = await fetch(apiUrl('/auth/csrf'), {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const payload = await readResponse<{ csrfToken: string }>(response);
  return payload.csrfToken;
}

async function mutate<T>(path: string, body?: unknown): Promise<T> {
  const csrfToken = await getCsrfToken();
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return readResponse<T>(response);
}

export async function registerAccount(input: RegistrationInput) {
  return mutate<{ user: AuthUser; profile: unknown }>('/auth/register', input);
}

export async function login(input: { email: string; password: string }) {
  return mutate<{ user: AuthUser }>('/auth/login', input);
}

export async function changeInitialPassword(input: {
  currentPassword: string;
  newPassword: string;
}) {
  return mutate<{ success: true }>('/auth/password/initial', input);
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const response = await fetch(apiUrl('/auth/me'), {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  if (response.status === 401) return null;
  const payload = await readResponse<{ user: AuthUser }>(response);
  return payload.user;
}

export async function logout(): Promise<void> {
  await mutate<{ success: true }>('/auth/logout');
}

export async function closeOtherSessions(): Promise<number> {
  const payload = await mutate<{ closedCount: number }>(
    '/auth/sessions/close-others',
  );
  return payload.closedCount;
}
