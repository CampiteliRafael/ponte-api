export type AccountBlockReviewDecision =
  'MAINTAIN_BLOCK' | 'MODIFY_BLOCK' | 'REVOKE_BLOCK';

export interface PendingBlockReview {
  id: string;
  requestReason: string;
  requestedAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    role: 'CLIENT' | 'PROVIDER';
  };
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

async function post<T>(path: string, body: unknown): Promise<T> {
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

export function requestBlockReview(input: {
  email: string;
  password: string;
  reason: string;
}) {
  return post<{ submitted: true; reviewToken?: string }>(
    '/api/account/block-review',
    input,
  );
}

export function getBlockReviewStatus(token: string) {
  return post<{
    requestedAt: string;
    decision: AccountBlockReviewDecision | null;
    decisionReason: string | null;
    reviewedAt: string | null;
  }>('/api/account/block-review/status', { token });
}

export async function listPendingBlockReviews(): Promise<PendingBlockReview[]> {
  const response = await fetch('/api/admin/accounts/block-reviews', {
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<PendingBlockReview[]>(response);
}

export function decideBlockReview(
  reviewId: string,
  decision: AccountBlockReviewDecision,
  reason: string,
) {
  return post<{ decision: AccountBlockReviewDecision; status: string }>(
    `/api/admin/accounts/block-reviews/${reviewId}/decision`,
    { decision, reason },
  );
}
