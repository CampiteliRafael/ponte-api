import { AuthApiError } from './auth-client';
import type { ProviderServiceCategory } from './auth-client';

export type ProviderServiceMode = 'IN_PERSON' | 'REMOTE';

export interface PublicProviderProfile {
  id: string;
  professionalName: string;
  servicesDescription: string;
  city: string | null;
  state: string | null;
  serviceCategories: ProviderServiceCategory[];
  serviceModes: ProviderServiceMode[];
}

export interface ProviderProfile extends PublicProviderProfile {
  phone: string | null;
  isActive: boolean;
  auditEvents: Array<{
    action: 'PROFILE_UPDATED' | 'PROFILE_DEACTIVATED' | 'PROFILE_ACTIVATED';
    occurredAt: string;
  }>;
}

export interface ProviderSearch {
  page?: number;
  pageSize?: number;
  category?: ProviderServiceCategory | '';
  mode?: ProviderServiceMode | '';
  city?: string;
  state?: string;
  name?: string;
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
      message ?? 'Não foi possível concluir a operação.',
      response.status,
    );
  }
  return payload as T;
}

async function csrfToken() {
  const response = await fetch('/api/auth/csrf', {
    credentials: 'include',
    cache: 'no-store',
  });
  return (await readResponse<{ csrfToken: string }>(response)).csrfToken;
}

async function mutate<T>(
  path: string,
  method: 'PATCH' | 'POST',
  body?: unknown,
) {
  const token = await csrfToken();
  const response = await fetch(path, {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'X-CSRF-Token': token,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return readResponse<T>(response);
}

export async function searchProviders(query: ProviderSearch) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const response = await fetch(`/api/providers?${params.toString()}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<{
    items: PublicProviderProfile[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
  }>(response);
}

export async function getPublicProvider(profileId: string) {
  const response = await fetch(
    `/api/providers/${encodeURIComponent(profileId)}`,
    {
      credentials: 'include',
      cache: 'no-store',
    },
  );
  return readResponse<PublicProviderProfile>(response);
}

export async function getMyProviderProfile() {
  const response = await fetch('/api/providers/me', {
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<ProviderProfile>(response);
}

export async function updateMyProviderProfile(
  input: Omit<ProviderProfile, 'id' | 'isActive' | 'auditEvents'>,
) {
  return mutate<{
    id: string;
    professionalName: string;
    servicesDescription: string;
  }>('/api/providers/me', 'PATCH', input);
}

export async function setMyProviderProfileActive(active: boolean) {
  return mutate<{ id: string; isActive: boolean }>(
    active ? '/api/providers/me/activate' : '/api/providers/me/deactivate',
    'POST',
  );
}
