# Ponte Payments API

API REST independente para criação e consulta de pagamentos, adaptada do projeto Ponte. Utiliza NestJS, TypeScript, PostgreSQL, Prisma ORM e integração com o Juntos Se Faz em ambiente Staging.

> **Atenção:** o ambiente Staging é uma simulação. Ele não movimenta dinheiro real. Não utilize dados reais de cartão nem credenciais de produção.

## Tecnologias

- Node.js 26.13.1 e pnpm 12.18.0
- NestJS 12 e TypeScript 6
- PostgreSQL 17 e Prisma ORM 7
- JWT Bearer (HS256) para autenticação
- Juntos Se Faz Gateway (Staging)
- Vitest e Playwright (testes mantidos do projeto-base)

## Arquitetura

O NestJS é executado como API HTTP independente. Não depende de Next.js, BFF, cookies de sessão ou segredo compartilhado entre aplicações. As rotas protegidas recebem JWT no cabeçalho `Authorization: Bearer <token>`.

O escopo HTTP é pagamentos e autenticação. Usuários, contratos, propostas e solicitações permanecem no schema/migrations como dependências relacionais do fluxo financeiro e da autorização; seus módulos HTTP não são expostos nesta API.

## Requisitos

- Node.js 26.13.1
- pnpm 12.18.0
- Docker e Docker Compose (ou PostgreSQL 17 instalado)
- Token Juntos Se Faz Staging para testar operações no gateway

## Executar com Docker Compose

1. Copie o arquivo de ambiente:

   ```bash
   cp .env.example .env
   ```

2. Defina uma senha local para o PostgreSQL e gere um segredo JWT aleatório com pelo menos 32 bytes. Por exemplo, em Node.js:

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
   ```

   Configure os valores em `.env`. Para testar pagamentos, informe também o token Staging em `JUNTOS_SE_FAZ_API_TOKEN`.

3. Suba o banco, aplique as migrations e inicie a API:

   ```bash
   docker compose up --build -d
   docker compose ps
   ```

4. A API estará disponível em `http://localhost:3001/api/v1`. Consulte `docker compose logs -f api` para acompanhar a inicialização.

5. Para encerrar sem apagar os dados:

   ```bash
   docker compose down
   ```

Para apagar também o volume local do banco (ação destrutiva):

```bash
docker compose down -v
```

## Executar sem Docker

1. Instale as dependências: `pnpm install`.
2. Copie `.env.example` para `.env` e configure `DATABASE_URL`, `JWT_SECRET`, as chaves HMAC de identificação e, para pagamentos, `JUNTOS_SE_FAZ_API_TOKEN`.
3. Gere o cliente e aplique migrations:

   ```bash
   pnpm --filter @ponte-servicos/api prisma:generate
   pnpm --filter @ponte-servicos/api prisma:migrate:deploy
   ```

4. Inicie a API: `pnpm --filter @ponte-servicos/api start:dev`.

## Swagger / OpenAPI

- Swagger UI: [http://localhost:3001/api/v1/docs](http://localhost:3001/api/v1/docs)
- Documento OpenAPI JSON: [http://localhost:3001/api/v1/openapi.json](http://localhost:3001/api/v1/openapi.json)

A interface Swagger UI carrega a distribuição oficial via CDN. É necessária conexão à internet para carregar os recursos visuais; o documento OpenAPI é servido pela própria API.

## Autenticação

Faça login com uma conta CLIENT ativa já cadastrada no banco:

```bash
curl -X POST http://localhost:3001/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"client@example.com","password":"your-password"}'
```

Use o campo `accessToken` retornado nas rotas protegidas:

```bash
curl http://localhost:3001/api/v1/payments \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

O JWT utiliza HS256, expiração configurável (padrão 15 minutos) e segredo de no mínimo 32 bytes. O guard valida assinatura, algoritmo, expiração, usuário ativo e papel no banco a cada requisição protegida. O login reutiliza as proteções de autenticação do projeto-base, incluindo hash Argon2id e controles progressivos contra tentativas inválidas.

## Endpoints

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/v1/health/database` | Verifica disponibilidade do PostgreSQL |
| POST | `/api/v1/auth/login` | Autentica e emite JWT |
| GET | `/api/v1/auth/me` | Identidade autenticada |
| POST | `/api/v1/payments` | Cria tentativa para pagamento existente (contractId, stage, method) |
| GET | `/api/v1/payments?page=1&limit=20` | Histórico paginado do cliente autenticado |
| GET | `/api/v1/payments/:paymentId` | Detalhes e histórico de tentativas |
| POST | `/api/v1/contracts/:contractId/payments/:stage/attempts` | Cria tentativa INITIAL ou FINAL |
| POST | `/api/v1/payments/:paymentId/attempts/:attemptId/simulate-approval` | Simula aprovação no Staging |
| POST | `/api/v1/payments/:paymentId/attempts/:attemptId/simulate-decline` | Simula recusa no Staging |

A criação em `POST /payments` exige `contractId`, `stage` (`INITIAL` ou `FINAL`) e `method` (`PIX` ou `CARD`). O recurso de pagamento e seu valor precisam existir previamente pelo fluxo de contratação do Ponte; esta rota inicia uma tentativa, não cria uma contratação. As rotas de pagamentos exigem JWT e retornam somente pagamentos pertencentes ao cliente autenticado. A paginação aceita `page >= 1` e `limit` entre 1 e 100. A criação recebe somente `method` (`PIX` ou `CARD`); valor e estado financeiro são determinados pelo backend.

## Fluxo de pagamento

1. O cliente autentica e recebe JWT.
2. O cliente solicita uma tentativa para uma etapa de pagamento de um contrato existente.
3. O backend valida propriedade, estado do contrato, prazo, valor e ausência de tentativa ativa.
4. O backend cria a tentativa e chama o gateway com o token mantido exclusivamente no servidor.
5. A resposta validada do Staging é persistida.
6. O cliente pode simular aprovação ou recusa e consultar o histórico.

As regras de divisão em sinal/saldo, cálculos em centavos, estados e transições de contrato foram preservadas da implementação original. O cliente não pode enviar valor nem estado financeiro.

## Testes e validação

Comandos disponíveis:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Foi adicionado teste unitário para emissão, validação e rejeição de JWT adulterado. Os testes existentes do domínio e do gateway foram mantidos. A validação local desta branch deve ser executada em ambiente com dependências e PostgreSQL disponíveis; não se declara aprovação de build/testes sem essa execução.

## Segurança e configuração

- Nunca versionar `.env` ou tokens.
- `JWT_SECRET` deve ser aleatório, privado e diferente por ambiente.
- O token Juntos Se Faz permanece exclusivamente no backend.
- O guard consulta o banco e rejeita contas inativas ou com papel divergente.
- Consultas verificam a propriedade do pagamento e não expõem dados de outros clientes.
- O Staging deve ser tratado como simulação.

## Uso de inteligência artificial

ChatGPT foi utilizado como apoio à análise do repositório, planejamento da adaptação, implementação assistida de autenticação JWT, endpoints de consulta, documentação OpenAPI e README. O código e as decisões devem ser revisados pelo responsável. A validação local da adaptação permanece pendente e está explicitamente indicada acima.

## Repositório

https://github.com/CampiteliRafael/ponte-api
