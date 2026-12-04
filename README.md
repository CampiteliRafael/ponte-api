# Ponte Payments API

API REST independente para criação e consulta de pagamentos, adaptada do projeto Ponte para o desafio técnico de Desenvolvedor Back-end Júnior.

A aplicação utiliza NestJS, TypeScript, PostgreSQL e Prisma, com integração ao gateway **Juntos Se Faz em Staging**. O frontend Next.js e o BFF não são necessários para executar ou consumir a API.

> **Importante:** o ambiente Staging é demonstrativo. As transações são simuladas e não movimentam dinheiro real.

## Escopo

O escopo desta entrega é gerenciamento de pagamentos. A composição NestJS registra somente autenticação, pagamentos, acesso ao banco, health checks e documentação OpenAPI.

Algumas entidades do domínio original permanecem no schema e nas migrations porque pagamentos dependem de contratos e usuários para validar titularidade, permissões, etapas, prazos e integridade referencial. Não foram removidas regras financeiras nem tabelas necessárias ao fluxo.

## Tecnologias

- Node.js 26.13.1
- TypeScript 6
- NestJS 12
- PostgreSQL 17
- Prisma 7 com adapter PostgreSQL
- JWT HS256 para autenticação Bearer
- Argon2 para verificação de senhas
- Juntos Se Faz Gateway — Staging
- Vitest para testes automatizados
- Docker Compose para ambiente local

## Arquitetura resumida

```text
Cliente HTTP / Swagger UI
          |
          v
NestJS REST API (/api/v1)
  |-- Auth (login + JWT)
  |-- Payments (criação, simulação e consulta)
  |-- Payment Gateway (Juntos Se Faz Staging)
  |-- Prisma
          |
          v
      PostgreSQL
```

A API é executada diretamente pelo NestJS. Não exige Next.js, cookies de sessão, CSRF ou `API_INTERNAL_SHARED_SECRET`. O cliente envia `Authorization: Bearer <token>`; o guard valida a assinatura, expiração, existência, papel e estado atual da conta.

## Pré-requisitos

- Node.js 26.13.1
- pnpm 12.18.0
- Docker e Docker Compose (ou PostgreSQL 17 instalado)
- Credencial de acesso ao gateway Juntos Se Faz Staging

## Configuração local

1. Instale as dependências:

   ```bash
   pnpm install
   ```

2. Copie o arquivo de exemplo:

   ```bash
   cp .env.example .env
   ```

3. Configure no mínimo:
   - `POSTGRES_PASSWORD`: senha local do PostgreSQL.
   - `DATABASE_URL`: conexão usada pela API e pelo Prisma.
   - `JWT_SECRET`: segredo aleatório com pelo menos 32 bytes.
   - `JUNTOS_SE_FAZ_API_TOKEN`: token de Staging fornecido pelo gateway.
   - `AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION` e `AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64`: chave HMAC para controles de abuso do login.

   Gere um segredo JWT com:

   ```bash
   openssl rand -base64 48
   ```

   Não reutilize os valores ilustrativos do `.env.example` em ambientes compartilhados ou de produção. Nunca versione o arquivo `.env`.

4. Suba o banco:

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

A API estará disponível em `http://localhost:3001/api/v1`.

## Execução com Docker Compose

Configure o `.env` e execute:

```bash
docker compose up --build
```

O Compose inicia PostgreSQL, aplica migrations e inicia a API. As portas são vinculadas a `127.0.0.1` por padrão. Para parar:

```bash
docker compose down
```

Para remover também os dados locais do banco (ação destrutiva):

```bash
docker compose down -v
```

## Swagger / OpenAPI

Com a API em execução:

- Swagger UI: [http://localhost:3001/api/v1/docs](http://localhost:3001/api/v1/docs)
- Documento OpenAPI JSON: [http://localhost:3001/api/v1/openapi.json](http://localhost:3001/api/v1/openapi.json)

O Swagger UI carrega a interface oficial swagger-ui-dist e permite informar o JWT pelo botão **Authorize** e testar as operações documentadas.

## Autenticação e preparação dos dados

As rotas de pagamentos exigem uma conta ativa com papel `CLIENT`. O endpoint `POST /api/v1/auth/login` autentica contas já persistidas e emite JWT de curta duração. Não existe cadastro público de clientes nesta API; a criação de contas permanece fora do escopo do serviço de pagamentos.

Para executar o fluxo completo, o banco precisa conter um usuário CLIENT ativo e um contrato elegível pertencente a esse cliente. Esses registros devem ser criados por um processo administrativo/seed controlado, respeitando os relacionamentos e estados válidos do domínio. Não utilize credenciais reais ou dados pessoais em ambientes de demonstração.

Exemplo de login:

```bash
curl -X POST http://localhost:3001/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"client@example.com","password":"your-password"}'
```

Use o campo `accessToken` retornado como Bearer token nas rotas protegidas.

## Endpoints

Prefixo global: `/api/v1`.

| Método | Endpoint | Autenticação | Descrição |
|---|---|---|---|
| GET | `/` | Não | Liveness da API |
| GET | `/health/database` | Não | Verifica conexão com PostgreSQL |
| POST | `/auth/login` | Não | Autentica e emite JWT |
| GET | `/auth/me` | JWT | Consulta identidade autenticada |
| POST | `/payments` | JWT | Cria tentativa informando contrato, etapa e método |
| GET | `/payments` | JWT | Lista pagamentos próprios, com paginação e filtros |
| GET | `/payments/:paymentId` | JWT | Consulta pagamento e histórico de tentativas |
| POST | `/contracts/:contractId/payments/:stage/attempts` | JWT | Cria tentativa para etapa INITIAL ou FINAL |
| POST | `/payments/:paymentId/attempts/:attemptId/simulate-approval` | JWT | Solicita aprovação simulada no Staging |
| POST | `/payments/:paymentId/attempts/:attemptId/simulate-decline` | JWT | Solicita recusa simulada no Staging |

### Criar tentativa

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

Métodos aceitos: `PIX` e `CARD`. O valor e o estado são controlados pelo backend; não envie valor, status ou identificadores do gateway.

### Consultar histórico

```http
GET /api/v1/payments?page=1&limit=20&stage=INITIAL&status=PENDING
Authorization: Bearer <accessToken>
```

Paginação: `page` mínimo 1; `limit` padrão 20 e máximo 100. Filtros opcionais: `stage` (INITIAL/FINAL) e `status` (PENDING, PROCESSING, PAID, FAILED, CANCELLED, EXPIRED). A consulta é sempre limitada ao cliente autenticado.

## Fluxo de pagamento

1. O cliente autenticado solicita uma tentativa para um contrato e etapa elegíveis.
2. O backend valida usuário, titularidade, estado do contrato, prazo, etapa e ausência de tentativa ativa.
3. O backend calcula/recupera o valor em centavos a partir das regras existentes, registra a tentativa e chama o gateway.
4. A resposta validada do Staging é persistida no PostgreSQL.
5. A ação de simulação de aprovação ou recusa é solicitada ao gateway pelo backend; o cliente nunca define diretamente o estado financeiro.
6. O histórico de pagamentos e tentativas pode ser consultado pelo proprietário.

O fluxo original de pagamento em duas etapas, os cálculos em centavos, os prazos e as transições de estado foram preservados. A etapa INITIAL e a etapa FINAL continuam vinculadas ao ciclo de vida do contrato.

## Gateway Juntos Se Faz

- Ambiente: Staging.
- Base URL configurada pelo serviço: `https://www.juntosefaz.com.br/gateway/api/v1`.
- Autenticação externa: Bearer token mantido somente no backend.
- Timeout da chamada: 15 segundos.
- A API valida status, ambiente, indicador de simulação e dados da transação retornados.
- Credencial: variável `JUNTOS_SE_FAZ_API_TOKEN`.

O Staging é simulado e não deve ser apresentado como cobrança real. Não há promessa de webhook, reembolso real ou liquidação financeira nesta entrega.

## Testes e qualidade

Comandos disponíveis:

```bash
pnpm test
pnpm typecheck
pnpm build
pnpm check
```

`pnpm check` executa formatação, lint, verificação TypeScript, testes e build. Testes de integração que dependem de PostgreSQL devem utilizar uma base isolada de testes e nunca apontar para dados reais.

## Segurança

- Segredos e tokens somente por variáveis de ambiente.
- JWT HS256 com segredo mínimo de 32 bytes e validade configurável (15 minutos por padrão).
- Verificação de conta ativa e papel no guard.
- Hash de senha Argon2 no fluxo de autenticação existente.
- Validação de titularidade do pagamento no serviço de domínio.
- Não aceitar valor ou estado financeiro informado pelo cliente.
- Timeout e validação das respostas do gateway.
- Mensagens de erro sem exposição de tokens, SQL ou stack traces.
- PostgreSQL e API publicados em loopback no Compose local por padrão.

## Uso de inteligência artificial

Ferramentas utilizadas como apoio:
- ChatGPT: análise dos requisitos, revisão da arquitetura, planejamento da adaptação, apoio na implementação e elaboração/revisão da documentação.
- GitHub Copilot/assistentes de código: apoio pontual à navegação e escrita de código, quando utilizado no ambiente de desenvolvimento.

O código deve ser revisado pelo candidato, e as alterações precisam ser validadas por formatação, lint, TypeScript, testes automatizados e build. O uso de IA não substitui a compreensão das regras financeiras, segurança, contratos HTTP e integração externa.

## Estrutura relevante

```text
apps/api/src/
  auth/          # Login e autenticação JWT
  payments/      # Pagamentos, gateway e consultas
  docs/          # OpenAPI JSON e Swagger UI
  health/        # Health checks
  prisma/        # Conexão Prisma/PostgreSQL
  main.ts
  app.module.ts
apps/api/prisma/
  schema.prisma
  migrations/
docs/
  # Documentação de arquitetura, segurança e decisões
```

## Limitações conhecidas

- Não há cadastro público de clientes; o fluxo pressupõe usuário e contrato previamente cadastrados.
- A API não oferece frontend.
- A integração utiliza somente Staging simulado.
- A interface Swagger UI depende do carregamento do swagger-ui-dist via CDN; o JSON OpenAPI é servido localmente pela própria API.
- O deploy público não está configurado neste repositório.
