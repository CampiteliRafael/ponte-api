import { Controller, Get, Header, Res } from '@nestjs/common';
import type { ServerResponse } from 'node:http';

const errorResponse = (statusCode: number, error: string) => ({
  description: error,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/Error' },
      example: {
        statusCode,
        message: statusCode === 401 ? 'Unauthorized' : statusCode === 403 ? 'Forbidden' : statusCode === 404 ? 'Resource not found' : statusCode === 409 ? 'Conflict with the current resource state' : statusCode === 503 ? 'Service temporarily unavailable' : 'Invalid request',
        error,
      },
    },
  },
});

const attemptCreatedResponse = {
  description: 'Payment attempt created and persisted',
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/PaymentAttempt' },
      example: {
        id: '7f4c2f15-cc6e-4c5e-a87e-0c0b61d5d2f1',
        attemptNumber: 1,
        method: 'PIX',
        status: 'PENDING',
        environment: 'staging',
        simulated: true,
        createdAt: '2026-12-04T12:00:00.000Z',
        completedAt: null,
      },
    },
  },
};

const actionResponse = {
  description: 'Gateway Staging action confirmed and persisted',
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/PaymentAttempt' },
      example: {
        id: '7f4c2f15-cc6e-4c5e-a87e-0c0b61d5d2f1',
        attemptNumber: 1,
        method: 'PIX',
        status: 'PAID',
        environment: 'staging',
        simulated: true,
        createdAt: '2026-12-04T12:00:00.000Z',
        completedAt: '2026-12-04T12:01:00.000Z',
      },
    },
  },
};

const bearer = [{ bearerAuth: [] }];

const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Ponte Payments API',
    version: '1.0.0',
    description:
      'API REST independente para criação e consulta de pagamentos. Integração Juntos Se Faz exclusivamente em Staging: as operações são simuladas e não movimentam dinheiro real.',
    contact: { name: 'Ponte API' },
  },
  servers: [{ url: '/api/v1', description: 'API local' }],
  tags: [
    { name: 'Health', description: 'Disponibilidade da API e do banco' },
    { name: 'Authentication', description: 'Autenticação JWT' },
    { name: 'Payments', description: 'Pagamentos e histórico de tentativas' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Informe o accessToken retornado em POST /auth/login.',
      },
    },
    schemas: {
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        additionalProperties: false,
        properties: {
          email: { type: 'string', format: 'email', maxLength: 320 },
          password: { type: 'string', format: 'password', maxLength: 1024 },
        },
        example: { email: 'client@example.test', password: 'your-password' },
      },
      LoginResponse: {
        type: 'object',
        properties: {
          accessToken: { type: 'string' },
          tokenType: { type: 'string', example: 'Bearer' },
          expiresIn: { type: 'integer', example: 900 },
          user: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              fullName: { type: 'string' },
              email: { type: 'string', format: 'email' },
              role: { type: 'string', example: 'CLIENT' },
              status: { type: 'string', example: 'ACTIVE' },
            },
          },
        },
      },
      PaymentAttemptRequest: {
        type: 'object',
        required: ['method'],
        additionalProperties: false,
        properties: {
          method: { type: 'string', enum: ['PIX', 'CARD'], example: 'PIX' },
        },
      },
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
      PaymentAttempt: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          attemptNumber: { type: 'integer' },
          method: { type: 'string', enum: ['PIX', 'CARD'] },
          status: {
            type: 'string',
            enum: ['PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED'],
          },
          environment: { type: 'string', example: 'staging' },
          simulated: { type: 'boolean', example: true },
          createdAt: { type: 'string', format: 'date-time' },
          completedAt: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      Payment: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          contractId: { type: 'string', format: 'uuid' },
          stage: { type: 'string', enum: ['INITIAL', 'FINAL'] },
          amountCents: { type: 'integer', example: 12500 },
          status: {
            type: 'string',
            enum: ['PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED'],
          },
          dueAt: { type: 'string', format: 'date-time' },
          paidAt: { type: 'string', format: 'date-time', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
          attempts: {
            type: 'array',
            items: { $ref: '#/components/schemas/PaymentAttempt' },
          },
        },
      },
      PaymentList: {
        type: 'object',
        properties: {
          data: { type: 'array', items: { $ref: '#/components/schemas/Payment' } },
          pagination: {
            type: 'object',
            properties: {
              page: { type: 'integer' },
              limit: { type: 'integer' },
              total: { type: 'integer' },
              totalPages: { type: 'integer' },
            },
          },
          filters: {
            type: 'object',
            properties: {
              stage: { type: 'string', enum: ['INITIAL', 'FINAL'] },
              status: { type: 'string' },
            },
          },
        },
      },
      Error: {
        type: 'object',
        properties: {
          statusCode: { type: 'integer' },
          message: {
            oneOf: [
              { type: 'string' },
              { type: 'array', items: { type: 'string' } },
            ],
          },
          error: { type: 'string' },
        },
      },
    },
  },
  paths: {
    '/': {
      get: {
        tags: ['Health'],
        summary: 'API liveness',
        responses: {
          '200': {
            description: 'API is running',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    service: { type: 'string', example: 'ponte-payments-api' },
                    status: { type: 'string', example: 'ok' },
                  },
                },
                example: { service: 'ponte-payments-api', status: 'ok' },
              },
            },
          },
        },
      },
    },
    '/health/database': {
      get: {
        tags: ['Health'],
        summary: 'Database readiness',
        responses: {
          '200': {
            description: 'Database connection is healthy',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    service: { type: 'string' },
                    status: { type: 'string', enum: ['ok'] },
                    database: { type: 'string', enum: ['ok'] },
                  },
                },
                example: {
                  service: 'ponte-payments-api',
                  status: 'ok',
                  database: 'ok',
                },
              },
            },
          },
          '503': errorResponse(503, 'Service Unavailable'),
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Authenticate and issue a short-lived JWT',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/LoginRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'JWT issued',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/LoginResponse' },
                example: {
                  accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.example.signature',
                  tokenType: 'Bearer',
                  expiresIn: 900,
                  user: {
                    id: '2b7c1f11-0c0f-4d84-a3a3-3fbb0c1b0a10',
                    fullName: 'Cliente de demonstração',
                    email: 'client@example.test',
                    role: 'CLIENT',
                    status: 'ACTIVE',
                  },
                },
              },
            },
          },
          '400': errorResponse(400, 'Bad Request'),
          '401': errorResponse(401, 'Unauthorized'),
          '403': errorResponse(403, 'Forbidden'),
          '503': errorResponse(503, 'Service Unavailable'),
        },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Authentication'],
        security: bearer,
        summary: 'Return authenticated user identity',
        responses: {
          '200': {
            description: 'Authenticated identity',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    user: {
                      type: 'object',
                      properties: {
                        id: { type: 'string', format: 'uuid' },
                        fullName: { type: 'string' },
                        email: { type: 'string', format: 'email' },
                        role: { type: 'string', example: 'CLIENT' },
                        status: { type: 'string', example: 'ACTIVE' },
                      },
                    },
                  },
                },
                example: {
                  user: {
                    id: '2b7c1f11-0c0f-4d84-a3a3-3fbb0c1b0a10',
                    fullName: 'Cliente de demonstração',
                    email: 'client@example.test',
                    role: 'CLIENT',
                    status: 'ACTIVE',
                  },
                },
              },
            },
          },
          '401': errorResponse(401, 'Unauthorized'),
          '403': errorResponse(403, 'Forbidden'),
        },
      },
    },
    '/payments': {
      get: {
        tags: ['Payments'],
        security: bearer,
        summary: 'List payments owned by the authenticated client',
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer', minimum: 1, default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
          { in: 'query', name: 'stage', schema: { type: 'string', enum: ['INITIAL', 'FINAL'] } },
          {
            in: 'query',
            name: 'status',
            schema: {
              type: 'string',
              enum: ['PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED'],
            },
          },
        ],
        responses: {
          '200': {
            description: 'Paginated and optionally filtered payment history',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/PaymentList' },
                example: {
                  data: [
                    {
                      id: '8a2c1f11-0c0f-4d84-a3a3-3fbb0c1b0a10',
                      contractId: 'd7b3c8f0-0e5a-4f6d-9b12-1d3a4e5f6789',
                      stage: 'INITIAL',
                      amountCents: 10000,
                      status: 'PENDING',
                      dueAt: '2026-12-12T12:00:00.000Z',
                      paidAt: null,
                      createdAt: '2026-12-05T12:00:00.000Z',
                      updatedAt: '2026-12-05T12:00:00.000Z',
                      attempts: [],
                    },
                  ],
                  pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
                  filters: {},
                },
              },
            },
          },
          '400': errorResponse(400, 'Bad Request'),
          '401': errorResponse(401, 'Unauthorized'),
          '403': errorResponse(403, 'Forbidden'),
        },
      },
      post: {
        tags: ['Payments'],
        security: bearer,
        summary: 'Create a payment attempt for a contract stage',
        description:
          'The amount and payment status are calculated and controlled by the API. The contract and payment stage must already exist and be eligible.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreatePaymentRequest' },
            },
          },
        },
        responses: {
          '201': attemptCreatedResponse,
          '400': errorResponse(400, 'Bad Request'),
          '401': errorResponse(401, 'Unauthorized'),
          '403': errorResponse(403, 'Forbidden'),
          '404': errorResponse(404, 'Not Found'),
          '409': errorResponse(409, 'Conflict'),
          '503': errorResponse(503, 'Service Unavailable'),
        },
      },
    },
    '/payments/{paymentId}': {
      get: {
        tags: ['Payments'],
        security: bearer,
        summary: 'Get a payment and its attempt history',
        parameters: [
          {
            in: 'path',
            name: 'paymentId',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': {
            description: 'Payment details',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Payment' },
                example: {
                  id: '8a2c1f11-0c0f-4d84-a3a3-3fbb0c1b0a10',
                  contractId: 'd7b3c8f0-0e5a-4f6d-9b12-1d3a4e5f6789',
                  stage: 'INITIAL',
                  amountCents: 10000,
                  status: 'PENDING',
                  dueAt: '2026-12-12T12:00:00.000Z',
                  paidAt: null,
                  createdAt: '2026-12-05T12:00:00.000Z',
                  updatedAt: '2026-12-05T12:00:00.000Z',
                  attempts: [],
                },
              },
            },
          },
          '401': errorResponse(401, 'Unauthorized'),
          '403': errorResponse(403, 'Forbidden'),
          '404': errorResponse(404, 'Not Found'),
        },
      },
    },
    '/contracts/{contractId}/payments/{stage}/attempts': {
      post: {
        tags: ['Payments'],
        security: bearer,
        summary: 'Create a payment attempt through Juntos Se Faz Staging',
        parameters: [
          {
            in: 'path',
            name: 'contractId',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
          {
            in: 'path',
            name: 'stage',
            required: true,
            schema: { type: 'string', enum: ['INITIAL', 'FINAL'] },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/PaymentAttemptRequest' },
              example: { method: 'PIX' },
            },
          },
        },
        responses: {
          '201': attemptCreatedResponse,
          '400': errorResponse(400, 'Bad Request'),
          '401': errorResponse(401, 'Unauthorized'),
          '403': errorResponse(403, 'Forbidden'),
          '404': errorResponse(404, 'Not Found'),
          '409': errorResponse(409, 'Conflict'),
          '503': errorResponse(503, 'Service Unavailable'),
        },
      },
    },
    '/payments/{paymentId}/attempts/{attemptId}/simulate-approval': {
      post: {
        tags: ['Payments'],
        security: bearer,
        summary: 'Simulate approval in Staging',
        parameters: [
          {
            in: 'path',
            name: 'paymentId',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
          {
            in: 'path',
            name: 'attemptId',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': actionResponse,
          '400': errorResponse(400, 'Bad Request'),
          '401': errorResponse(401, 'Unauthorized'),
          '403': errorResponse(403, 'Forbidden'),
          '404': errorResponse(404, 'Not Found'),
          '409': errorResponse(409, 'Conflict'),
          '503': errorResponse(503, 'Service Unavailable'),
        },
      },
    },
    '/payments/{paymentId}/attempts/{attemptId}/simulate-decline': {
      post: {
        tags: ['Payments'],
        security: bearer,
        summary: 'Simulate decline in Staging',
        parameters: [
          {
            in: 'path',
            name: 'paymentId',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
          {
            in: 'path',
            name: 'attemptId',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': actionResponse,
          '400': errorResponse(400, 'Bad Request'),
          '401': errorResponse(401, 'Unauthorized'),
          '403': errorResponse(403, 'Forbidden'),
          '404': errorResponse(404, 'Not Found'),
          '409': errorResponse(409, 'Conflict'),
          '503': errorResponse(503, 'Service Unavailable'),
        },
      },
    },
  },
}

@Controller()
export class OpenApiController {
  @Get('openapi.json')
  @Header('Content-Type', 'application/json')
  getOpenApi() {
    return openApiDocument;
  }

  @Get('docs')
  @Header('Content-Type', 'text/html; charset=utf-8')
  getSwaggerUi(@Res() response: ServerResponse) {
    response.end(
      `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Ponte Payments API — Swagger UI</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => SwaggerUIBundle({
      url: '/api/v1/openapi.json',
      dom_id: '#swagger-ui',
      deepLinking: true,
      persistAuthorization: true
    });
  </script>
</body>
</html>`,
    );
  }
}
