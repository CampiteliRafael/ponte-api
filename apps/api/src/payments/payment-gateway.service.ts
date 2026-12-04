import { Injectable, ServiceUnavailableException } from '@nestjs/common';

const GATEWAY_BASE_URL = 'https://www.juntosefaz.com.br/gateway/api/v1';
const GATEWAY_TIMEOUT_MS = 15_000;

export type GatewayPaymentMethod = 'pix' | 'card';
export type GatewayPaymentAction = 'approve' | 'decline' | 'cancel' | 'refund';

export interface GatewayPaymentResponse {
  id: string;
  status:
    'pending' | 'approved' | 'declined' | 'failed' | 'cancelled' | 'refunded';
  environment: 'staging';
  simulated: true;
  createdAt: string;
  amount?: number;
  currency?: string;
  reference?: string;
  method?: string;
}

function parseGatewayResponse(value: unknown): GatewayPaymentResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ServiceUnavailableException(
      'Invalid response from payment gateway.',
    );
  }
  const payload = value as Record<string, unknown>;
  const statuses = [
    'pending',
    'approved',
    'declined',
    'failed',
    'cancelled',
    'refunded',
  ];
  if (
    typeof payload.id !== 'string' ||
    payload.id.length === 0 ||
    payload.id.length > 160 ||
    typeof payload.status !== 'string' ||
    !statuses.includes(payload.status) ||
    payload.environment !== 'staging' ||
    payload.simulated !== true ||
    typeof payload.created_at !== 'string' ||
    !Number.isFinite(Date.parse(payload.created_at))
  ) {
    throw new ServiceUnavailableException(
      'Unexpected payment gateway response.',
    );
  }
  return {
    id: payload.id,
    status: payload.status as GatewayPaymentResponse['status'],
    environment: 'staging',
    simulated: true,
    createdAt: payload.created_at,
    ...(typeof payload.amount === 'number' ? { amount: payload.amount } : {}),
    ...(typeof payload.currency === 'string'
      ? { currency: payload.currency }
      : {}),
    ...(typeof payload.reference === 'string'
      ? { reference: payload.reference }
      : {}),
    ...(typeof payload.method === 'string' ? { method: payload.method } : {}),
  };
}

@Injectable()
export class PaymentGatewayService {
  async createPayment(input: {
    amountCents: number;
    reference: string;
    method: GatewayPaymentMethod;
  }): Promise<GatewayPaymentResponse> {
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
      throw new TypeError(
        'Gateway amount must be a positive integer in cents.',
      );
    }
    const expectedAmount = input.amountCents / 100;
    const response = await this.request('/payments', {
      method: 'POST',
      body: JSON.stringify({
        amount: expectedAmount,
        currency: 'BRL',
        reference: input.reference,
        method: input.method,
      }),
    });
    if (
      response.amount !== expectedAmount ||
      response.currency !== 'BRL' ||
      response.reference !== input.reference ||
      response.method !== input.method
    ) {
      throw new ServiceUnavailableException(
        'Payment gateway Staging returned mismatched payment details.',
      );
    }
    return response;
  }

  async performAction(
    paymentId: string,
    action: GatewayPaymentAction,
  ): Promise<GatewayPaymentResponse> {
    if (!paymentId || paymentId.length > 160) {
      throw new TypeError('Gateway payment identifier is invalid.');
    }
    return this.request(
      `/payments/${encodeURIComponent(paymentId)}/${action}`,
      {
        method: 'POST',
        body: JSON.stringify({ reason: 'Ponte Staging demonstration' }),
      },
    );
  }

  async refundPayment(paymentId: string): Promise<GatewayPaymentResponse> {
    const response = await this.performAction(paymentId, 'refund');
    if (
      response.status !== 'refunded' ||
      response.environment !== 'staging' ||
      response.simulated !== true
    ) {
      throw new ServiceUnavailableException(
        'Payment gateway Staging did not confirm the requested refund simulation.',
      );
    }
    return response;
  }

  private async request(
    path: string,
    init: { method: 'POST'; body: string },
  ): Promise<GatewayPaymentResponse> {
    const token = process.env.JUNTOS_SE_FAZ_API_TOKEN;
    if (!token || token.trim().length === 0) {
      throw new ServiceUnavailableException(
        'Payment gateway Staging is not configured on the server.',
      );
    }
    let response: Response;
    try {
      response = await fetch(`${GATEWAY_BASE_URL}${path}`, {
        method: init.method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: init.body,
        cache: 'no-store',
        signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Payment gateway Staging is temporarily unavailable.',
      );
    }
    if (!response.ok) {
      throw new ServiceUnavailableException(
        'Payment gateway Staging rejected or could not process the request.',
      );
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new ServiceUnavailableException(
        'Payment gateway Staging returned an invalid response.',
      );
    }
    return parseGatewayResponse(payload);
  }
}
