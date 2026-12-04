import { Controller, Get, Header, Res } from '@nestjs/common';
import type { ServerResponse } from 'node:http';

const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Ponte Payments API',
    version: '1.0.0',
    description: 'API independente de pagamentos com integração Juntos Se Faz em ambiente Staging. As operações no Staging são simuladas e não movimentam dinheiro real.',
  },
  servers: [{ url: '/api/v1', description: 'API local' }],
  tags: [{ name: 'Authentication' }, { name: 'Payments' }],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      LoginRequest: { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', format: 'email', example: 'client@example.com' }, password: { type: 'string', format: 'password', example: 'ChangeMe123!' } }, additionalProperties: false },
      PaymentAttemptRequest: { type: 'object', required: ['method'], properties: { method: { type: 'string', enum: ['PIX', 'CARD'], example: 'PIX' } }, additionalProperties: false },
      CreatePaymentRequest: {
        type: 'object',
        required: ['contractId', 'stage', 'method'],
        additionalProperties: false,
        properties: {
          contractId: { type: 'string', format: 'uuid' },
          stage: { type: 'string', enum: ['INITIAL', 'FINAL'] },
          method: { type: 'string', enum: ['PIX', 'CARD'] },
        },
        example: {
          contractId: 'd7b3c8f0-0e5a-4f6d-9b12-1d3a4e5f6789',
          stage: 'INITIAL',
          method: 'PIX',
        },
      },
      PaymentAttempt: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, attemptNumber: { type: 'integer' }, method: { type: 'string', enum: ['PIX', 'CARD'] }, status: { type: 'string', enum: ['PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED'] }, environment: { type: 'string', example: 'staging' }, simulated: { type: 'boolean', example: true }, createdAt: { type: 'string', format: 'date-time' }, completedAt: { type: 'string', format: 'date-time', nullable: true } } },
      Payment: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, contractId: { type: 'string', format: 'uuid' }, stage: { type: 'string', enum: ['INITIAL', 'FINAL'] }, amountCents: { type: 'integer', example: 12500 }, status: { type: 'string', enum: ['PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED'] }, dueAt: { type: 'string', format: 'date-time' }, paidAt: { type: 'string', format: 'date-time', nullable: true }, attempts: { type: 'array', items: { $ref: '#/components/schemas/PaymentAttempt' } } } },
      Error: { type: 'object', properties: { statusCode: { type: 'integer' }, message: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] }, error: { type: 'string' } } },
    },
  },
  paths: {
    '/auth/login': { post: { tags: ['Authentication'], summary: 'Authenticate and issue a JWT', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' }, example: { email: 'client@example.com', password: 'ChangeMe123!' } } } }, responses: { '200': { description: 'JWT issued' }, '401': { description: 'Invalid credentials', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } }, '403': { description: 'Account is not active' }, '503': { description: 'Authentication service unavailable' } } } } },
    '/auth/me': { get: { tags: ['Authentication'], security: [{ bearerAuth: [] }], summary: 'Return authenticated user identity', responses: { '200': { description: 'Authenticated identity' }, '401': { description: 'Missing or invalid JWT' } } } },
    '/payments': { get: { tags: ['Payments'], security: [{ bearerAuth: [] }], summary: 'List payments owned by the authenticated client', parameters: [{ in: 'query', name: 'page', schema: { type: 'integer', minimum: 1, default: 1 } }, { in: 'query', name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } }], responses: { '200': { description: 'Paginated payment history' }, '401': { description: 'Missing or invalid JWT' }, '400': { description: 'Invalid pagination' } } } },
    '/payments/{paymentId}': { get: { tags: ['Payments'], security: [{ bearerAuth: [] }], summary: 'Get a payment and its attempt history', parameters: [{ in: 'path', name: 'paymentId', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { description: 'Payment details', content: { 'application/json': { schema: { $ref: '#/components/schemas/Payment' } } } }, '401': { description: 'Missing or invalid JWT' }, '404': { description: 'Payment not found' } } } },
    '/contracts/{contractId}/payments/{stage}/attempts': { post: { tags: ['Payments'], security: [{ bearerAuth: [] }], summary: 'Create a payment attempt through Juntos Se Faz Staging', parameters: [{ in: 'path', name: 'contractId', required: true, schema: { type: 'string', format: 'uuid' } }, { in: 'path', name: 'stage', required: true, schema: { type: 'string', enum: ['INITIAL', 'FINAL'] } }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/PaymentAttemptRequest' }, example: { method: 'PIX' } } } }, responses: { '201': { description: 'Payment attempt created' }, '400': { description: 'Invalid input' }, '401': { description: 'Missing or invalid JWT' }, '404': { description: 'Contract payment not found' }, '409': { description: 'Payment stage unavailable or active attempt exists' }, '503': { description: 'Gateway unavailable or not configured' } } } },
    '/payments/{paymentId}/attempts/{attemptId}/simulate-approval': { post: { tags: ['Payments'], security: [{ bearerAuth: [] }], summary: 'Simulate approval in Staging', parameters: [{ in: 'path', name: 'paymentId', required: true, schema: { type: 'string', format: 'uuid' } }, { in: 'path', name: 'attemptId', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { description: 'Staging approval result' }, '401': { description: 'Missing or invalid JWT' }, '404': { description: 'Attempt not found' }, '409': { description: 'Attempt cannot be simulated' }, '503': { description: 'Gateway unavailable' } } } },
    '/payments/{paymentId}/attempts/{attemptId}/simulate-decline': { post: { tags: ['Payments'], security: [{ bearerAuth: [] }], summary: 'Simulate decline in Staging', parameters: [{ in: 'path', name: 'paymentId', required: true, schema: { type: 'string', format: 'uuid' } }, { in: 'path', name: 'attemptId', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { description: 'Staging decline result' }, '401': { description: 'Missing or invalid JWT' }, '404': { description: 'Attempt not found' }, '409': { description: 'Attempt cannot be simulated' }, '503': { description: 'Gateway unavailable' } } } },
  },
};

@Controller()
export class OpenApiController {
  @Get('openapi.json')
  @Header('Content-Type', 'application/json')
  getOpenApi() { return openApiDocument; }

  @Get('docs')
  @Header('Content-Type', 'text/html; charset=utf-8')
  getSwaggerUi(@Res() response: ServerResponse) {
    response.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ponte Payments API — Swagger UI</title><link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"></head><body><div id="swagger-ui"></div><script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script><script>window.onload=()=>SwaggerUIBundle({url:'/api/v1/openapi.json',dom_id:'#swagger-ui',deepLinking:true,persistAuthorization:true});</script></body></html>`);
  }
}
