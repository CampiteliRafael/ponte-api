import { afterEach, describe, expect, it, vi } from 'vitest';
import { PaymentGatewayService } from './payment-gateway.service.js';

const token = 'staging-token-for-tests';
function response(status: string, overrides: Record<string, unknown> = {}) {
  return new Response(
    JSON.stringify({
      id: 'payments_demo',
      status,
      environment: 'staging',
      simulated: true,
      created_at: '2026-11-30T12:00:00.000Z',
      amount: 1,
      currency: 'BRL',
      reference: 'test',
      method: 'card',
      ...overrides,
    }),
    { status: 201, headers: { 'Content-Type': 'application/json' } },
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('PaymentGatewayService', () => {
  it('creates a BRL payment with the backend credential and integer-cent conversion', async () => {
    vi.stubEnv('JUNTOS_SE_FAZ_API_TOKEN', token);
    const fetchMock = vi.fn<typeof fetch>(async () =>
      response('pending', {
        amount: 125.5,
        reference: 'contract-payment-attempt-1',
        method: 'pix',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = await new PaymentGatewayService().createPayment({
      amountCents: 12_550,
      reference: 'contract-payment-attempt-1',
      method: 'pix',
    });
    expect(result.status).toBe('pending');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(
      'https://www.juntosefaz.com.br/gateway/api/v1/payments',
    );
    expect(new Headers(init?.headers).get('authorization')).toBe(
      `Bearer ${token}`,
    );
    expect(JSON.parse(String(init?.body))).toEqual({
      amount: 125.5,
      currency: 'BRL',
      reference: 'contract-payment-attempt-1',
      method: 'pix',
    });
  });

  it('performs documented Staging payment actions', async () => {
    vi.stubEnv('JUNTOS_SE_FAZ_API_TOKEN', token);
    const fetchMock = vi.fn<typeof fetch>(async () => response('approved'));
    vi.stubGlobal('fetch', fetchMock);
    await new PaymentGatewayService().performAction('payments_demo', 'approve');
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://www.juntosefaz.com.br/gateway/api/v1/payments/payments_demo/approve',
    );
  });

  it('accepts a refund only as an explicitly simulated Staging result', async () => {
    vi.stubEnv('JUNTOS_SE_FAZ_API_TOKEN', token);
    const fetchMock = vi.fn<typeof fetch>(async () =>
      response('refunded', { amount: undefined }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = await new PaymentGatewayService().refundPayment(
      'payments_demo',
    );
    expect(result).toMatchObject({
      status: 'refunded',
      environment: 'staging',
      simulated: true,
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://www.juntosefaz.com.br/gateway/api/v1/payments/payments_demo/refund',
    );

    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => response('approved')),
    );
    await expect(
      new PaymentGatewayService().refundPayment('payments_demo'),
    ).rejects.toThrow('did not confirm the requested refund simulation');
  });

  it('fails closed when the token is missing', async () => {
    vi.stubEnv('JUNTOS_SE_FAZ_API_TOKEN', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      new PaymentGatewayService().createPayment({
        amountCents: 100,
        reference: 'test',
        method: 'card',
      }),
    ).rejects.toThrow('Payment gateway Staging is not configured');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects responses that are not explicitly simulated Staging responses', async () => {
    vi.stubEnv('JUNTOS_SE_FAZ_API_TOKEN', token);
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () =>
        response('approved', { simulated: false }),
      ),
    );
    await expect(
      new PaymentGatewayService().createPayment({
        amountCents: 100,
        reference: 'test',
        method: 'card',
      }),
    ).rejects.toThrow('Unexpected payment gateway response');
  });

  it('maps upstream errors and timeouts to a generic service error', async () => {
    vi.stubEnv('JUNTOS_SE_FAZ_API_TOKEN', token);
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => new Response(null, { status: 401 })),
    );
    await expect(
      new PaymentGatewayService().createPayment({
        amountCents: 100,
        reference: 'test',
        method: 'card',
      }),
    ).rejects.toThrow('Payment gateway Staging rejected');
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => {
        throw new DOMException('timeout', 'TimeoutError');
      }),
    );
    await expect(
      new PaymentGatewayService().createPayment({
        amountCents: 100,
        reference: 'test',
        method: 'card',
      }),
    ).rejects.toThrow('temporarily unavailable');
  });
});
