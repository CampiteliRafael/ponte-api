const MAX_REQUEST_BODY_BYTES = 1_048_576;
const UPSTREAM_TIMEOUT_MS = 15_000;
const EXPOSED_API_ROUTES = new Map<string, string>([
  ['auth/csrf', 'GET'],
  ['auth/register', 'POST'],
  ['auth/login', 'POST'],
  ['auth/me', 'GET'],
  ['auth/logout', 'POST'],
  ['auth/sessions/close-others', 'POST'],
  ['auth/password/initial', 'POST'],
  ['admin/accounts', 'GET,POST'],
  ['admin/accounts/users', 'GET'],
  ['admin/accounts/audit', 'GET'],
  ['admin/accounts/block-reviews', 'GET'],
  ['account/block-review', 'POST'],
  ['account/block-review/status', 'POST'],
  ['admin/security/alerts', 'GET'],
  ['service-requests', 'GET,POST'],
  ['proposals/mine', 'GET'],
  ['contracts/mine', 'GET'],
  ['occurrences/mine', 'GET'],
  ['occurrences', 'POST'],
  ['admin/occurrences', 'GET'],
  ['admin/occurrence-administrators', 'GET'],
  ['notifications', 'GET'],
  ['notifications/unread-count', 'GET'],
  ['notifications/read-all', 'POST'],
]);
const UUID_PATTERN =
  '[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const PROVIDER_PROFILE_ROUTE = new RegExp(
  '^providers(?:/(?:me(?:/(?:activate|deactivate))?|' + UUID_PATTERN + '))?$',
  'i',
);
const SERVICE_REQUEST_ROUTE = new RegExp(
  `^service-requests/${UUID_PATTERN}(?:/(cancel|proposals))?$`,
  'i',
);
const SERVICE_REQUEST_ATTACHMENT_ROUTE = new RegExp(
  `^service-requests/${UUID_PATTERN}/attachments/${UUID_PATTERN}$`,
  'i',
);
const PROPOSAL_ROUTE = new RegExp(
  `^proposals/${UUID_PATTERN}(?:/(withdraw|reject|accept))?$`,
  'i',
);
const ADMIN_ACCOUNT_ROUTE = new RegExp(
  `^admin/accounts/${UUID_PATTERN}/(block|unblock|deactivate|reactivate)$`,
  'i',
);
const ADMIN_ACCOUNT_PROFILE_ROUTE = new RegExp(
  `^admin/accounts/${UUID_PATTERN}$`,
  'i',
);
const ADMIN_BLOCK_REVIEW_ROUTE = new RegExp(
  `^admin/accounts/block-reviews/${UUID_PATTERN}/decision$`,
  'i',
);
const CONTRACT_ACTION_ROUTE = new RegExp(
  `^contracts/${UUID_PATTERN}/(?:service-completed|cancel|cancellations(?:/${UUID_PATTERN}/respond)?|payments/(?:INITIAL|FINAL)/attempts)$`,
  'i',
);
const OCCURRENCE_ROUTE = new RegExp(
  `^occurrences/${UUID_PATTERN}(?:/(?:messages|review|attachments/${UUID_PATTERN}))?$`,
  'i',
);
const ADMIN_OCCURRENCE_ROUTE = new RegExp(
  `^admin/occurrences/${UUID_PATTERN}(?:/(?:assignment|start|extend|decision|clarifications|moderation|duplicate|reopen|close|recusal(?:/${UUID_PATTERN}/resolve)?))?$`,
  'i',
);
const NOTIFICATION_READ_ROUTE = new RegExp(
  `^notifications/${UUID_PATTERN}/read$`,
  'i',
);
const PAYMENT_ATTEMPT_ACTION_ROUTE = new RegExp(
  `^payments/${UUID_PATTERN}/attempts/${UUID_PATTERN}/(?:simulate-approval|simulate-decline)$`,
  'i',
);
const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'content-type',
  'cookie',
  'origin',
  'x-csrf-token',
] as const;
const FORWARDED_RESPONSE_HEADERS = [
  'cache-control',
  'content-disposition',
  'content-type',
  'etag',
  'last-modified',
  'retry-after',
  'www-authenticate',
  'x-content-type-options',
] as const;

class RequestBodyTooLargeError extends Error {}

function getInternalApiConfig(): {
  baseUrl: URL;
  secret: string;
  forwardClientIpChain: boolean;
} | null {
  const secret = process.env.API_INTERNAL_SHARED_SECRET;
  const configuredUrl =
    process.env.API_INTERNAL_URL ??
    (process.env.NODE_ENV === 'production'
      ? undefined
      : 'http://127.0.0.1:3001');
  if (!secret || secret.length < 32 || !configuredUrl) return null;

  try {
    const baseUrl = new URL(configuredUrl);
    if (
      !['http:', 'https:'].includes(baseUrl.protocol) ||
      (process.env.NODE_ENV === 'production' &&
        baseUrl.protocol !== 'https:') ||
      baseUrl.username.length > 0 ||
      baseUrl.password.length > 0 ||
      baseUrl.pathname !== '/' ||
      baseUrl.search.length > 0 ||
      baseUrl.hash.length > 0
    ) {
      return null;
    }
    return {
      baseUrl,
      secret,
      forwardClientIpChain: process.env.BFF_TRUSTED_INGRESS === 'true',
    };
  } catch {
    return null;
  }
}

async function readLimitedBody(
  request: Request,
  maxBytes = MAX_REQUEST_BODY_BYTES,
): Promise<Uint8Array> {
  const declaredLength = request.headers.get('content-length');
  if (
    declaredLength &&
    /^\d+$/.test(declaredLength) &&
    Number(declaredLength) > maxBytes
  ) {
    throw new RequestBodyTooLargeError();
  }
  if (!request.body) return new Uint8Array();

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new RequestBodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function jsonError(status: number, message: string): Response {
  return Response.json({ message }, { status });
}

export async function proxyToApi(
  request: Request,
  pathSegments: string[],
): Promise<Response> {
  if (
    pathSegments.length === 0 ||
    pathSegments.some(
      (segment) =>
        segment.length === 0 ||
        segment === '.' ||
        segment === '..' ||
        segment.includes('/') ||
        segment.includes('\\'),
    )
  ) {
    return jsonError(400, 'Invalid API path.');
  }
  const routePath = pathSegments.join('/');
  const allowedMethods =
    EXPOSED_API_ROUTES.get(routePath) ??
    (PROVIDER_PROFILE_ROUTE.test(routePath)
      ? routePath === 'providers' ||
        (routePath.split('/').length === 2 && !routePath.endsWith('/me'))
        ? 'GET'
        : routePath === 'providers/me'
          ? 'GET,PATCH'
          : 'POST'
      : SERVICE_REQUEST_ROUTE.test(routePath)
        ? routePath.endsWith('/cancel')
          ? 'POST'
          : routePath.endsWith('/proposals')
            ? 'GET,POST'
            : 'GET'
        : SERVICE_REQUEST_ATTACHMENT_ROUTE.test(routePath)
          ? 'GET'
          : PROPOSAL_ROUTE.test(routePath)
            ? /(?:withdraw|reject|accept)$/i.test(routePath)
              ? 'POST'
              : 'PATCH'
            : ADMIN_ACCOUNT_ROUTE.test(routePath)
              ? 'POST'
              : ADMIN_ACCOUNT_PROFILE_ROUTE.test(routePath)
                ? 'PATCH'
                : ADMIN_BLOCK_REVIEW_ROUTE.test(routePath)
                  ? 'POST'
                  : OCCURRENCE_ROUTE.test(routePath)
                    ? routePath.includes('/attachments/')
                      ? 'GET'
                      : routePath.endsWith('/review') ||
                          routePath.endsWith('/messages')
                        ? 'POST'
                        : 'GET'
                    : ADMIN_OCCURRENCE_ROUTE.test(routePath)
                      ? routePath.endsWith('/assignment')
                        ? 'PATCH'
                        : 'POST'
                      : NOTIFICATION_READ_ROUTE.test(routePath)
                        ? 'PATCH'
                        : CONTRACT_ACTION_ROUTE.test(routePath) ||
                            PAYMENT_ATTEMPT_ACTION_ROUTE.test(routePath)
                          ? 'POST'
                          : undefined);
  const expectedMethods = allowedMethods?.split(',');
  if (expectedMethods === undefined) {
    return jsonError(404, 'API route not found.');
  }
  if (!expectedMethods.includes(request.method.toUpperCase())) {
    return jsonError(405, 'Method not allowed.');
  }

  const config = getInternalApiConfig();
  if (!config) {
    return jsonError(503, 'Service temporarily unavailable.');
  }

  let body: Uint8Array | undefined;
  if (request.method !== 'GET') {
    try {
      const maxBodyBytes =
        (routePath === 'service-requests' ||
          routePath === 'occurrences' ||
          /^(?:occurrences\/[0-9a-f-]+\/messages)$/i.test(routePath)) &&
        request.method === 'POST'
          ? 16 * 1024 * 1024
          : MAX_REQUEST_BODY_BYTES;
      body = await readLimitedBody(request, maxBodyBytes);
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) {
        return jsonError(413, 'Request body exceeds the allowed size limit.');
      }
      return jsonError(400, 'Invalid request body.');
    }
  }

  const incomingUrl = new URL(request.url);
  const apiPath = pathSegments
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const upstreamUrl = new URL(
    `/api/v1/${apiPath}${incomingUrl.search}`,
    config.baseUrl,
  );
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  if (config.forwardClientIpChain) {
    const forwardedFor = request.headers.get('x-forwarded-for');
    if (forwardedFor !== null) headers.set('X-Forwarded-For', forwardedFor);
  }
  headers.set('X-Internal-Api-Key', config.secret);

  const upstreamBody =
    body === undefined ? undefined : new ArrayBuffer(body.byteLength);
  if (body !== undefined && upstreamBody !== undefined) {
    new Uint8Array(upstreamBody).set(body);
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      ...(upstreamBody === undefined ? {} : { body: upstreamBody }),
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    const responseHeaders = new Headers();
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value !== null) responseHeaders.set(name, value);
    }
    for (const cookie of upstream.headers.getSetCookie()) {
      responseHeaders.append('Set-Cookie', cookie);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    ) {
      return jsonError(504, 'The API did not respond within the allowed time.');
    }
    return jsonError(503, 'Service temporarily unavailable.');
  }
}
