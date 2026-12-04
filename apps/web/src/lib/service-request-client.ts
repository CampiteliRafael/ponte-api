import type { ProviderServiceCategory } from './auth-client';

export type ServiceRequestMode = 'IN_PERSON' | 'REMOTE';
export type ServiceRequestStatus =
  'OPEN' | 'CONTRACTED' | 'CANCELLED' | 'EXPIRED';

export interface ServiceRequestAttachment {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface ServiceRequest {
  id: string;
  title: string;
  description: string;
  category: ProviderServiceCategory;
  mode: ServiceRequestMode;
  city: string | null;
  state: string | null;
  desiredExecutionAt: string;
  status: ServiceRequestStatus;
  publishedAt: string;
  expiresAt: string;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  attachments: ServiceRequestAttachment[];
}

export interface ServiceRequestQuery {
  page?: number;
  pageSize?: number;
  category?: ProviderServiceCategory | '';
  mode?: ServiceRequestMode | '';
  city?: string;
  state?: string;
}

export interface ServiceRequestPage {
  items: ServiceRequest[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export class ServiceRequestApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ServiceRequestApiError';
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => null)) as {
    message?: string | string[];
  } | null;
  if (!response.ok) {
    const message = Array.isArray(payload?.message)
      ? payload.message.join(', ')
      : payload?.message;
    throw new ServiceRequestApiError(
      message ?? 'Não foi possível concluir a operação.',
      response.status,
    );
  }

  return payload as T;
}

async function getCsrfToken(): Promise<string> {
  const response = await fetch('/api/auth/csrf', {
    credentials: 'include',
    cache: 'no-store',
  });
  const payload = await readResponse<{ csrfToken: string }>(response);
  return payload.csrfToken;
}

async function mutate<T>(path: string, body?: unknown): Promise<T> {
  const token = await getCsrfToken();
  const response = await fetch(`/api/${path}`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': token,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  return readResponse<T>(response);
}

export async function createServiceRequest(input: {
  title: string;
  description: string;
  category: ProviderServiceCategory;
  mode: ServiceRequestMode;
  city?: string | null;
  state?: string | null;
  desiredExecutionAt: string;
  attachments?: File[];
}): Promise<ServiceRequest> {
  const form = new FormData();
  form.set('title', input.title);
  form.set('description', input.description);
  form.set('category', input.category);
  form.set('mode', input.mode);
  form.set('desiredExecutionAt', input.desiredExecutionAt);
  if (input.city) form.set('city', input.city);
  if (input.state) form.set('state', input.state);
  for (const file of input.attachments ?? []) {
    form.append('attachments', file, file.name);
  }

  const token = await getCsrfToken();
  const response = await fetch('/api/service-requests', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'X-CSRF-Token': token },
    body: form,
  });
  return readResponse<ServiceRequest>(response);
}

export async function cancelServiceRequest(
  id: string,
): Promise<ServiceRequest> {
  return mutate<ServiceRequest>(
    `service-requests/${encodeURIComponent(id)}/cancel`,
  );
}

export async function getServiceRequest(id: string): Promise<ServiceRequest> {
  const response = await fetch(
    `/api/service-requests/${encodeURIComponent(id)}`,
    {
      credentials: 'include',
      cache: 'no-store',
    },
  );
  return readResponse<ServiceRequest>(response);
}

export async function listServiceRequests(
  query: ServiceRequestQuery = {},
): Promise<ServiceRequestPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }

  const suffix = params.size ? `?${params.toString()}` : '';
  const response = await fetch(`/api/service-requests${suffix}`, {
    credentials: 'include',
    cache: 'no-store',
  });

  return readResponse<ServiceRequestPage>(response);
}
