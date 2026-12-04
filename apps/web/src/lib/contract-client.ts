export type ContractStatus =
  | 'AWAITING_INITIAL_PAYMENT'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'AWAITING_FINAL_PAYMENT'
  | 'PAID'
  | 'CANCELLED';

export type PaymentStage = 'INITIAL' | 'FINAL';
export type PaymentStatus =
  'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'EXPIRED';
export type PaymentMethod = 'PIX' | 'CARD';

export interface PaymentAttempt {
  id: string;
  attemptNumber: number;
  method: PaymentMethod;
  status: PaymentStatus;
  environment: string;
  simulated: boolean;
  createdAt: string;
  completedAt: string | null;
}

export interface ContractPayment {
  id: string;
  stage: PaymentStage;
  amountCents: number;
  status: PaymentStatus;
  dueAt: string;
  paidAt: string | null;
  attempts: PaymentAttempt[];
}

export interface Contract {
  id: string;
  totalAmountCents: number;
  status: ContractStatus;
  acceptedAt: string;
  initialPaymentDueAt: string;
  completedAt: string | null;
  finalPaymentDueAt: string | null;
  finalPaymentReminderAt: string | null;
  serviceRequest: {
    id: string;
    title: string;
    city: string | null;
    state: string | null;
  };
  proposal: {
    description: string;
    estimatedCompletionAt: string;
  };
  payments: ContractPayment[];
  cancellationRequests: Array<{
    id: string;
    initiatedById: string;
    kind: string;
    status: string;
    reason: string;
    refundCents: number;
    terms: string;
    requestedAt: string;
    confirmedAt: string | null;
    cancelledAt: string | null;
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
}

export class ContractApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ContractApiError';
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
    throw new ContractApiError(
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

export async function listMyContracts(): Promise<Contract[]> {
  const response = await fetch('/api/contracts/mine', {
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<Contract[]>(response);
}

export function completeContractService(contractId: string) {
  return mutate(
    `contracts/${encodeURIComponent(contractId)}/service-completed`,
  );
}

export function createPaymentAttempt(
  contractId: string,
  stage: PaymentStage,
  method: PaymentMethod,
) {
  return mutate(
    `contracts/${encodeURIComponent(contractId)}/payments/${stage}/attempts`,
    { method },
  );
}

export function simulatePaymentAction(
  paymentId: string,
  attemptId: string,
  action: 'approval' | 'decline',
) {
  return mutate(
    `payments/${encodeURIComponent(paymentId)}/attempts/${encodeURIComponent(attemptId)}/simulate-${action}`,
  );
}
