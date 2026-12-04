# Ponte Payments API

API REST independente para criação e consulta de pagamentos, adaptada do projeto Ponte. A aplicação utiliza NestJS, TypeScript, PostgreSQL, Prisma ORM e integração com o Juntos Se Faz em ambiente Staging.

> **Atenção:** o ambiente Staging é uma simulação. Ele não movimenta dinheiro real. Não utilize dados reais de cartão ou credenciais de produção.

## Tecnologias

- Node.js 26.13.1 e pnpm 12.18.0
- NestJS 12 e TypeScript 6
- PostgreSQL 17 e Prisma ORM 7
- JWT Bearer para autenticação
- Juntos Se Faz Gateway (Staging)
- Vitest e Playwright (testes existentes do repositório)

## Arquitetura

O NestJS é executado como API HTTP independente. Não há dependência de Next.js, BFF, cookies de sessão ou segredo compartilhado entre aplicações. As rotas protegidas recebem JWT no cabeçalho `Authorization: Bearer <token>`.

O domínio de pagamentos mantém referências a usuários, contratos, propostas e solicitações porque essas relações fazem parte das regras de autorização e do ciclo de vida financeiro herdado do Ponte. O escopo da API é pagamentos; as entidades relacionadas permanecem como dependências de persistência, não como módulos HTTP expostos.

## Requisitos

- Node.js 26.13.1
- pnpm 12.18.0
- Docker e Docker Compose (ou PostgreSQL 17 instalado)
- Token de acesso Juntos Se Faz Staging para testar operações no gateway

## Configuração local

1. Instale as dependências:

   ```bash
   pnpm install
   ```

2. Copie o arquivo de ambiente:

   ```bash
   cp .env.example .env
   ```

3. Gere um segredo JWT aleatório com pelo menos 32 bytes e configure `JWT_SECRET`. Configure também `DATABASE_URL` e o token Staging em `JUNTOS_SE_FAZ_API_TOKEN`.

4. Gere o Prisma Client e aplique as migrations:

   ```bash
   pnpm --filter @ponte-servicos/api prisma:generate
   pnpm --filter @ponte-servicos/api prisma:migrate:deploy
   ```

5. Inicie a API:

   ```bash
   pnpm --filter @ponte-servicos/api start:dev
   ```

A API estará disponível em `http://localhost:3001/api/v1`.

> O schema e as migrations foram preservados do Ponte para manter integridade referencial dos pagamentos. Para executar o fluxo completo, é necessário que exista um usuário CLIENT ativo e um pagamento associado a um contrato válido. A criação de solicitações, propostas e contratos não faz parte do escopo HTTP desta API.

## Swagger / OpenAPI

- Swagger UI: [http://localhost:3001/api/v1/docs](http://localhost:3001/api/v1/docs)
- Documento OpenAPI JSON: [http://localhost:3001/api/v1/openapi.json](http://localhost:3001/api/v1/openapi.json)

A interface Swagger UI carrega a distribuição oficial via CDN. É necessária conexão à internet para carregar os recursos visuais; o documento OpenAPI é servido pela própria API.

## Autenticação

Faça login com uma conta CLIENT ativa já cadastrada:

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

O JWT utiliza HS256, expiração configurável (padrão 15 minutos) e segredo de no mínimo 32 bytes. O guard consulta a conta no banco em cada requisição protegida para rejeitar contas desativadas e mudanças de papel.

## Endpoints

| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/v1/auth/login` | Autentica e emite JWT |
| GET | `/api/v1/auth/me` | Identidade autenticada |
| GET | `/api/v1/payments?page=1&limit=20` | Histórico de pagamentos do cliente autenticado |
| GET | `/api/v1/payments/:paymentId` | Detalhes e histórico de tentativas |
| POST | `/api/v1/contracts/:contractId/payments/:stage/attempts` | Cria tentativa INITIAL ou FINAL |
| POST | `/api/v1/payments/:paymentId/attempts/:attemptId/simulate-approval` | Simula aprovação no Staging |
| POST | `/api/v1/payments/:paymentId/attempts/:attemptId/simulate-decline` | Simula recusa no Staging |

As rotas de pagamentos exigem JWT e retornam somente pagamentos pertencentes ao cliente autenticado. A paginação aceita `page >= 1` e `limit` entre 1 e 100.

## Fluxo de pagamento

1. O cliente autentica e recebe JWT.
2. O cliente solicita uma tentativa para uma etapa de pagamento de um contrato existente.
3. O backend valida propriedade, estado do contrato, prazo, valor e ausência de tentativa ativa.
4. O backend cria a tentativa e chama o gateway com o token mantido exclusivamente no servidor.
5. A resposta validada do Staging é persistida.
6. O cliente pode simular aprovação ou recusa e consultar o histórico.

As regras de divisão em sinal/saldo, cálculos em centavos, estados e transições de contrato foram preservadas da implementação original. A API não aceita valor nem estado financeiro enviados pelo cliente.

## Testes e validação

Comandos disponíveis:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright test e2e/payments.spec.ts
```

Os testes existentes foram mantidos no repositório. **A validação local da branch adaptada ainda precisa ser executada** em ambiente com dependências instaladas e acesso ao GitHub; não se declara aprovação de build/testes nesta alteração.

## Segurança e configuração

- Nunca versionar `.env` ou tokens.
- `JWT_SECRET` deve ser aleatório, privado e diferente por ambiente.
- O token Juntos Se Faz permanece exclusivamente no backend.
- O guard valida assinatura, algoritmo, expiração, usuário ativo e papel.
- Consultas verificam propriedade do pagamento e não expõem dados de outros clientes.
- O Staging deve ser tratado como simulação.

## Uso de inteligência artificial

ChatGPT foi utilizado como apoio à análise do repositório, planejamento da adaptação, implementação assistida de autenticação JWT, endpoints de consulta, documentação OpenAPI e README. As alterações devem ser revisadas e validadas pelo responsável. A validação local da adaptação permanece pendente e está explicitamente indicada acima.

## Repositório

https://github.com/CampiteliRafael/ponte-api
