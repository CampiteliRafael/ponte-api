export type ProposalStatus =
  'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN' | 'CANCELLED' | 'EXPIRED';

export interface ProposalInput {
  amountCents: number;
  description: string;
  estimatedCompletionAt: string;
  notes?: string | null;
}

export interface Proposal {
  id: string;
  serviceRequestId: string;
  amountCents: number;
  description: string;
  estimatedCompletionAt: string;
  notes: string | null;
  status: ProposalStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
  versions: Array<{
    versionNumber: number;
    amountCents: number;
    description: string;
    estimatedCompletionAt: string;
    notes: string | null;
    changedAt: string;
  }>;
  provider?: {
    fullName: string;
    providerProfile: { professionalName: string } | null;
  };
  serviceRequest?: {
    id: string;
    title: string;
    status: string;
    city: string | null;
    state: string | null;
    attachments: Array<{
      id: string;
      originalName: string;
      sizeBytes: number;
    }>;
  };
}

export interface AcceptedProposalResult {
  proposal: Proposal;
  contract: {
    id: string;
    serviceRequestId: string;
    proposalId: string;
    totalAmountCents: number;
    status: string;
    acceptedAt: string;
    initialPaymentDueAt: string;
  };
}

export class ProposalApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ProposalApiError';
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
    throw new ProposalApiError(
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

async function mutate<T>(
  path: string,
  method: 'POST' | 'PATCH',
  body?: unknown,
): Promise<T> {
  const token = await getCsrfToken();
  const response = await fetch(`/api/${path}`, {
    method,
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

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<T>(response);
}

export function listProposalsForRequest(
  requestId: string,
): Promise<Proposal[]> {
  return get<Proposal[]>(
    `service-requests/${encodeURIComponent(requestId)}/proposals`,
  );
}

export function listMyProposals(): Promise<Proposal[]> {
  return get<Proposal[]>('proposals/mine');
}

export function createProposal(
  requestId: string,
  input: ProposalInput,
): Promise<Proposal> {
  return mutate(
    `service-requests/${encodeURIComponent(requestId)}/proposals`,
    'POST',
    input,
  );
}

export function updateProposal(
  proposalId: string,
  input: ProposalInput,
): Promise<Proposal> {
  return mutate(`proposals/${encodeURIComponent(proposalId)}`, 'PATCH', input);
}

export function withdrawProposal(proposalId: string): Promise<Proposal> {
  return mutate(`proposals/${encodeURIComponent(proposalId)}/withdraw`, 'POST');
}

export function rejectProposal(proposalId: string): Promise<Proposal> {
  return mutate(`proposals/${encodeURIComponent(proposalId)}/reject`, 'POST');
}

export function acceptProposal(
  proposalId: string,
): Promise<AcceptedProposalResult> {
  return mutate(`proposals/${encodeURIComponent(proposalId)}/accept`, 'POST');
}
