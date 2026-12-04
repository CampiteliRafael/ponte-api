export interface AdminUserRecord {
  id: string;
  fullName: string;
  email: string;
  role: 'CLIENT' | 'PROVIDER';
  status: 'ACTIVE' | 'ADMIN_BLOCKED' | 'DEACTIVATED';
  clientProfile: { id: string } | null;
  providerProfile: {
    professionalName: string;
    city: string | null;
    state: string | null;
    isActive: boolean;
  } | null;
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

export async function searchAdminUsers(
  search: string,
  role: '' | 'CLIENT' | 'PROVIDER',
): Promise<AdminUserRecord[]> {
  const query = new URLSearchParams();
  if (search) query.set('search', search);
  if (role) query.set('role', role);
  const response = await fetch(`/api/admin/accounts/users?${query}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<AdminUserRecord[]>(response);
}

export async function updateUserBlock(
  userId: string,
  blocked: boolean,
  reason: string,
) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(
    `/api/admin/accounts/${userId}/${blocked ? 'block' : 'unblock'}`,
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({ reason }),
    },
  );
  return readResponse<{
    status: 'ACTIVE' | 'ADMIN_BLOCKED';
    revokedSessions: number;
  }>(response);
}
