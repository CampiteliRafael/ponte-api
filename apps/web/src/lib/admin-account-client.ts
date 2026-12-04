export interface AdministratorAccount {
  id: string;
  fullName: string;
  email: string;
  status: 'ACTIVE' | 'ADMIN_BLOCKED' | 'DEACTIVATED';
  passwordChangeRequired: boolean;
  createdAt: string;
}

export interface AdministrativeAuditEntry {
  id: string;
  action: string;
  reason: string;
  createdAt: string;
  actor: { id: string; fullName: string };
  target: { id: string; fullName: string; email: string };
}

async function readResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => null)) as {
    message?: string | string[];
  } | null;
  if (!response.ok) {
    const message = Array.isArray(payload?.message)
      ? payload.message.join(', ')
      : payload?.message;
    throw new Error(message ?? 'A solicitação não pôde ser concluída.');
  }
  return payload as T;
}

async function getCsrfToken(): Promise<string> {
  const response = await fetch('/api/auth/csrf', {
    credentials: 'include',
    cache: 'no-store',
  });
  return (await readResponse<{ csrfToken: string }>(response)).csrfToken;
}

async function mutate<T>(path: string, body: unknown): Promise<T> {
  const csrfToken = await getCsrfToken();
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify(body),
  });
  return readResponse<T>(response);
}

async function update<T>(path: string, body: unknown): Promise<T> {
  const csrfToken = await getCsrfToken();
  const response = await fetch(path, {
    method: 'PATCH',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify(body),
  });
  return readResponse<T>(response);
}

export async function listAdministrators(
  search: string,
): Promise<AdministratorAccount[]> {
  const query = search ? `?search=${encodeURIComponent(search)}` : '';
  const response = await fetch(`/api/admin/accounts${query}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<AdministratorAccount[]>(response);
}

export async function listAdministrativeAudits(): Promise<
  AdministrativeAuditEntry[]
> {
  const response = await fetch('/api/admin/accounts/audit', {
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<AdministrativeAuditEntry[]>(response);
}

export async function createAdministrator(input: {
  fullName: string;
  email: string;
  reason: string;
}) {
  return mutate<{
    user: AdministratorAccount;
    temporaryPassword: string;
  }>('/api/admin/accounts', input);
}

export async function setAdministratorActive(
  userId: string,
  active: boolean,
  reason: string,
) {
  const action = active ? 'reactivate' : 'deactivate';
  return mutate<{ status: string; revokedSessions: number }>(
    `/api/admin/accounts/${userId}/${action}`,
    { reason },
  );
}

export async function updateAdministrator(
  userId: string,
  input: { fullName: string; email: string; reason: string },
) {
  return update<{
    user: Omit<AdministratorAccount, 'createdAt'>;
    revokedSessions: number;
  }>(`/api/admin/accounts/${userId}`, input);
}
