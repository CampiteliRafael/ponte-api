export type OccurrenceStatus =
  'OPEN' | 'UNDER_REVIEW' | 'DECISION_ISSUED' | 'REVIEW_PENDING' | 'CLOSED';

export interface OccurrenceSummary {
  id: string;
  contractId: string;
  reason: string;
  status: OccurrenceStatus;
  openedAt: string;
  partyResponseDueAt: string;
  assignedAdminId?: string | null;
  assignedAt?: string | null;
  adminStartDueAt?: string | null;
  analysisDueAt?: string | null;
  reviewDueAt?: string | null;
  decidedAt?: string | null;
  closedAt?: string | null;
  contract: {
    serviceRequest: { title: string };
    client?: { id?: string; fullName: string };
    provider?: { id?: string; fullName: string };
  };
}

export interface OccurrenceAdmin {
  id: string;
  fullName: string;
  role: 'ADMIN' | 'SUPER_ADMIN';
}

export interface OccurrenceDetails extends OccurrenceSummary {
  description: string;
  assignedAdminId: string | null;
  analysisStartedAt: string | null;
  analysisDueAt: string | null;
  extensionUsed: boolean;
  reviewRequestedAt: string | null;
  reviewUsed: boolean;
  reviewDueAt: string | null;
  contract: OccurrenceSummary['contract'] & {
    clientId: string;
    providerId: string;
    cancellationRequests: Array<{
      id: string;
      kind: string;
      status: string;
      refundCents: number;
      terms: string;
      refunds: Array<{
        id: string;
        paymentId: string;
        amountCents: number;
        status: string;
        environment: string;
        simulated: boolean;
        requestedAt: string;
        completedAt: string | null;
      }>;
    }>;
  };
  messages: Array<{
    id: string;
    body: string;
    kind: string;
    createdAt: string;
    restrictedAt: string | null;
    author: { id: string; fullName: string; role: string };
    attachments: Array<{
      id: string;
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      restricted: boolean;
    }>;
  }>;
  decisions: Array<{
    id: string;
    kind: string;
    result: string;
    findingAgainst: string;
    justification: string;
    decidedAt: string;
    admin: { id: string; fullName: string };
  }>;
  recusals?: Array<{
    id: string;
    adminId: string;
    reason: string;
    resolvedAt: string | null;
    resolution: string | null;
    admin: { id: string; fullName: string };
  }>;
  auditEvents?: Array<{
    id: string;
    actorId: string | null;
    actorKind: 'USER' | 'SYSTEM';
    action: string;
    reason: string | null;
    occurredAt: string;
    actor: { id: string; fullName: string; role: string } | null;
  }>;
}

export class OccurrenceApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'OccurrenceApiError';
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
    throw new OccurrenceApiError(
      message ?? 'Não foi possível concluir a operação.',
      response.status,
    );
  }
  return payload as T;
}

async function getCsrfToken() {
  const response = await fetch('/api/auth/csrf', {
    credentials: 'include',
    cache: 'no-store',
  });
  return (await readResponse<{ csrfToken: string }>(response)).csrfToken;
}

async function mutate<T>(path: string, body?: unknown, method = 'POST') {
  const token = await getCsrfToken();
  const isForm = body instanceof FormData;
  const response = await fetch(`/api/${path}`, {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'X-CSRF-Token': token,
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined
      ? {}
      : { body: isForm ? body : JSON.stringify(body) }),
  });
  return readResponse<T>(response);
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<T>(response);
}

export function listMyOccurrences() {
  return get<OccurrenceSummary[]>('occurrences/mine');
}

export function listAdminOccurrences(
  filters: {
    status?: string;
    from?: string;
    to?: string;
    participantId?: string;
  } = {},
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  const suffix = query.size > 0 ? `?${query.toString()}` : '';
  return get<OccurrenceSummary[]>(`admin/occurrences${suffix}`);
}

export function listAssignableOccurrenceAdmins() {
  return get<OccurrenceAdmin[]>('admin/occurrence-administrators');
}

export function getOccurrence(occurrenceId: string) {
  return get<OccurrenceDetails>(
    `occurrences/${encodeURIComponent(occurrenceId)}`,
  );
}

export function openOccurrence(input: {
  contractId: string;
  reason: string;
  description: string;
  attachments: File[];
}) {
  const form = new FormData();
  form.set('contractId', input.contractId);
  form.set('reason', input.reason);
  form.set('description', input.description);
  for (const file of input.attachments) form.append('attachments', file);
  return mutate<{ id: string }>('occurrences', form);
}

export function addOccurrenceMessage(
  occurrenceId: string,
  body: string,
  attachments: File[],
) {
  const form = new FormData();
  form.set('body', body);
  for (const file of attachments) form.append('attachments', file);
  return mutate(
    `occurrences/${encodeURIComponent(occurrenceId)}/messages`,
    form,
  );
}

export function requestOccurrenceReview(
  occurrenceId: string,
  justification: string,
) {
  return mutate(`occurrences/${encodeURIComponent(occurrenceId)}/review`, {
    justification,
  });
}

export function adminOccurrenceAction(
  occurrenceId: string,
  action: string,
  body?: unknown,
  method = 'POST',
) {
  return mutate(
    `admin/occurrences/${encodeURIComponent(occurrenceId)}/${action}`,
    body,
    method,
  );
}

export function cancelContract(contractId: string, reason: string) {
  return mutate(`contracts/${encodeURIComponent(contractId)}/cancel`, {
    reason,
  });
}

export function requestConsensualCancellation(
  contractId: string,
  input: { reason: string; terms: string; refundCents: number },
) {
  return mutate(
    `contracts/${encodeURIComponent(contractId)}/cancellations`,
    input,
  );
}

export function respondToCancellation(
  contractId: string,
  cancellationId: string,
  accept: boolean,
) {
  return mutate(
    `contracts/${encodeURIComponent(contractId)}/cancellations/${encodeURIComponent(cancellationId)}/respond`,
    { accept },
  );
}
