# Ponte Payments API

API REST independente para criação e consulta de pagamentos, preparada para o desafio técnico de Desenvolvedor Back-end Júnior.

A solução utiliza **NestJS, TypeScript, PostgreSQL e Prisma**, com autenticação JWT e integração ao **Juntos Se Faz Gateway em Staging**. O repositório contém somente a aplicação de API e os recursos necessários para executá-la, testá-la e avaliá-la. O frontend e o BFF do projeto original não fazem parte deste repositório.

> O gateway está em Staging: as operações são simuladas e não movimentam dinheiro real.

## Escopo

- Autenticação independente por JWT Bearer.
- Criação de pagamentos e tentativas.
- Integração com Juntos Se Faz Staging.
- Consulta individual e histórico paginado/filtrado.
- Persistência PostgreSQL com Prisma.
- Validação de entrada, autorização por titularidade e tratamento de falhas.
- OpenAPI JSON e Swagger UI.
- Testes unitários e de integração da API.
- Docker Compose para execução local.

Entidades de domínio como usuários, contratos, propostas e solicitações permanecem no schema e nas migrations quando são necessárias à integridade, titularidade, prazos e transições financeiras existentes. Os controllers de funcionalidades fora do escopo do desafio não são registrados nem mantidos como endpoints públicos desta API. As regras financeiras aprovadas foram preservadas.

## Tecnologias

- Node.js 26.13.1
- pnpm 12.18.0
- TypeScript 6
- NestJS 12
- PostgreSQL 17
- Prisma 7 com adapter PostgreSQL
- JWT HS256 e Argon2
- Juntos Se Faz Gateway — Staging
- Vitest
- Docker Compose

## Arquitetura

```text
Cliente HTTP / Swagger UI
          |
          v
NestJS REST API (/api/v1)
  |-- Auth: login e JWT
  |-- Payments: criação e consultas
  |-- Payment Gateway: Juntos Se Faz Staging
  |-- Health checks
  |-- Prisma
          |
          v
      PostgreSQL
```

O consumidor acessa diretamente o NestJS e envia `Authorization: Bearer <token>`. Não há dependência de Next.js, sessão/cookie de navegador, CSRF ou segredo compartilhado com BFF.

## Pré-requisitos

- Node.js 26.13.1
- pnpm 12.18.0
- Docker e Docker Compose, ou PostgreSQL 17 instalado
- Token de acesso do Juntos Se Faz Staging

## Configuração local

1. Instale as dependências:

   ```bash
   pnpm install
   ```

2. Crie o arquivo de ambiente:

   ```bash
   cp .env.example .env
   ```

3. Configure as variáveis:

   | Variável | Finalidade |
   |---|---|
   | `POSTGRES_PASSWORD` | Senha do PostgreSQL local no Compose |
   | `DATABASE_URL` | Conexão PostgreSQL da API/Prisma |
   | `DATABASE_URL_TEST` | Banco isolado para testes de integração |
   | `JWT_SECRET` | Segredo JWT com pelo menos 32 bytes |
   | `JWT_EXPIRES_IN_SECONDS` | Validade do token (900 segundos por padrão) |
   | `AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION` | Versão da chave HMAC antiabuso |
   | `AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64` | Chave HMAC em Base64 |
   | `JUNTOS_SE_FAZ_API_TOKEN` | Token do gateway Staging |
   | `TRUSTED_PROXY_CIDRS` | CIDRs de proxies confiáveis, se aplicável |

   Gere um segredo JWT com `openssl rand -base64 48`. Os valores de exemplo são apenas locais; nunca versione `.env` ou credenciais reais.

4. Suba o PostgreSQL:

   ```bash
   docker compose up -d postgres
   ```

5. Gere o Prisma Client e aplique as migrations:

   ```bash
   pnpm --filter @ponte-servicos/api prisma:generate
   pnpm --filter @ponte-servicos/api prisma:migrate:deploy
   ```

6. Inicie a API:

   ```bash
   pnpm --filter @ponte-servicos/api start:dev
   ```

Base URL local: `http://localhost:3001/api/v1`.

## Docker Compose

Com o `.env` configurado:

```bash
docker compose up --build
```

O Compose sobe PostgreSQL, aplica migrations e inicia a API. Para encerrar:

```bash
docker compose down
```

Para apagar também os dados persistidos localmente (operação destrutiva):

```bash
docker compose down -v
```

## Swagger / OpenAPI

Com a API em execução:

- Swagger UI: [http://localhost:3001/api/v1/docs](http://localhost:3001/api/v1/docs)
- OpenAPI JSON: [http://localhost:3001/api/v1/openapi.json](http://localhost:3001/api/v1/openapi.json)

Na interface Swagger, utilize **Authorize** para informar o JWT e testar as rotas protegidas. A UI carrega `swagger-ui-dist` via CDN; a especificação JSON é servida pela própria API.

## Autenticação e dados necessários

`POST /api/v1/auth/login` autentica contas já cadastradas e emite um JWT. O fluxo de pagamentos exige usuário ativo com papel `CLIENT` e contrato elegível pertencente a esse cliente.

Não há cadastro público de clientes nem criação de contratos nesta API: esses recursos estão fora do escopo do desafio. Para testar pagamentos, o banco precisa conter registros válidos de cliente e contrato. Eles devem ser preparados por processo administrativo/seed controlado, respeitando os relacionamentos e estados do domínio; não use dados pessoais ou credenciais reais em demonstrações.

Exemplo de login:

```bash
curl -X POST http://localhost:3001/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"client@example.com","password":"your-password"}'
```

Use `accessToken` retornado como Bearer token.

## Endpoints

Prefixo global: `/api/v1`.

| Método | Rota | Autenticação | Finalidade |
|---|---|---|---|
| GET | `/` | Não | Liveness |
| GET | `/health/database` | Não | Health check PostgreSQL |
| POST | `/auth/login` | Não | Login e emissão JWT |
| GET | `/auth/me` | JWT | Identidade autenticada |
| POST | `/payments` | JWT | Criar pagamento |
| POST | `/contracts/:contractId/payments/:stage/attempts` | JWT | Criar tentativa INITIAL/FINAL |
| GET | `/payments` | JWT | Histórico paginado e filtrado |
| GET | `/payments/:paymentId` | JWT | Consultar pagamento e tentativas |
| POST | `/payments/:paymentId/attempts/:attemptId/simulate-approval` | JWT | Solicitar aprovação simulada |
| POST | `/payments/:paymentId/attempts/:attemptId/simulate-decline` | JWT | Solicitar recusa simulada |

### Exemplo de criação de tentativa

```http
POST /api/v1/contracts/{contractId}/payments/INITIAL/attempts
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
{
  "method": "PIX"
}
```

Métodos aceitos: `PIX` e `CARD`. Valor, estado e identificadores do gateway são controlados pelo backend e não devem ser enviados pelo cliente.

### Exemplo de consulta

```http
GET /api/v1/payments?page=1&limit=20&stage=INITIAL&status=PENDING
Authorization: Bearer <accessToken>
```

Paginação: `page` mínimo 1; `limit` padrão 20 e máximo 100. Filtros: `stage` (INITIAL/FINAL) e `status` (PENDING, PROCESSING, PAID, FAILED, CANCELLED, EXPIRED). A titularidade é sempre aplicada no banco para o cliente autenticado.

## Fluxo de pagamento

1. Cliente autenticado solicita uma tentativa para um contrato e etapa elegíveis.
2. Backend valida conta, titularidade, estado do contrato, prazo, etapa e tentativa ativa.
3. Backend calcula o valor conforme as regras existentes, registra a tentativa e chama o gateway.
4. Resposta validada do Staging é persistida no PostgreSQL.
5. Aprovação/recusa simulada é solicitada ao gateway; o cliente não define diretamente o estado financeiro.
6. Pagamentos e tentativas podem ser consultados pelo titular.

A divisão em duas etapas, os cálculos em centavos, os prazos e as transições originais foram preservados.

## Gateway Juntos Se Faz

- Ambiente: Staging.
- Base URL: `https://www.juntosefaz.com.br/gateway/api/v1`.
- Autenticação externa: Bearer token mantido somente no backend.
- Timeout: 15 segundos.
- Respostas verificadas quanto a status, ambiente, indicador de simulação e dados da transação.
- Credencial configurada em `JUNTOS_SE_FAZ_API_TOKEN`.

Não há cobrança real, webhooks ou reembolsos reais declarados como entregues.

## Testes e qualidade

```bash
pnpm test
pnpm typecheck
pnpm build
pnpm check
```

`pnpm check` executa formatação, lint, typecheck, testes e build. Testes de integração devem usar um banco isolado identificado como teste; nunca a base com dados reais.

## Segurança

- Segredos somente por variáveis de ambiente.
- JWT HS256 com segredo mínimo de 32 bytes e expiração configurável.
- Verificação de assinatura, expiração, usuário ativo e papel atual.
- Hash de senha Argon2 e controles progressivos contra abuso no login.
- Isolamento dos pagamentos pelo cliente autenticado.
- Valor e estado financeiro nunca aceitos como autoridade do cliente.
- Timeout e validação das respostas do gateway.
- Erros sem exposição de tokens, SQL ou stack traces.
- Portas locais do Compose vinculadas a loopback por padrão.

## Uso de inteligência artificial

ChatGPT foi utilizado como apoio à análise de requisitos, planejamento da adaptação, implementação e documentação. O código e as decisões devem ser revisados e compreendidos pelo candidato. A validação inclui formatação, lint, TypeScript, testes automatizados, build e CI.

## Estrutura do repositório

```text
apps/api/
  prisma/       # Schema e histórico de migrations
  src/
    auth/       # Autenticação e emissão/validação JWT
    payments/   # Pagamentos, gateway e consultas
    docs/       # OpenAPI JSON e Swagger UI
    health/     # Health checks
    prisma/     # Cliente e conexão PostgreSQL
    main.ts
    app.module.ts
docs/
  14-standalone-payments-api.md
  adr/          # Decisão sobre o gateway Staging
compose.yaml
.env.example
```

## Limitações conhecidas

- Cliente ativo e contrato elegível precisam existir previamente no banco.
- Não há frontend, cadastro público ou criação de contratos.
- Integração exclusivamente com Staging simulado.
- Swagger UI depende da CDN; OpenAPI JSON é local.
- Não há deploy público configurado.
