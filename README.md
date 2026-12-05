# Ponte Payments API

API REST independente para criação e consulta de pagamentos, preparada para o desafio técnico de Desenvolvedor Back-end Júnior.

A solução utiliza **NestJS, TypeScript, PostgreSQL e Prisma**, com autenticação JWT e integração ao **Juntos Se Faz Gateway em Staging**. O repositório contém somente a API e os recursos necessários para executá-la, testá-la e avaliá-la. O frontend e o BFF do projeto original não fazem parte deste repositório.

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

Entidades de domínio como usuários, contratos, propostas e solicitações permanecem no schema e nas migrations quando são necessárias à integridade, titularidade, prazos e transições financeiras existentes. Os controllers de funcionalidades fora do escopo do desafio não são registrados como endpoints públicos desta API. As regras financeiras aprovadas foram preservadas.

## Tecnologias

- Node.js 26.13.1 e npm 11+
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

## Isolamento do banco de dados

O ambiente local do `ponte-api` é independente do `ponte-servicos`:

- Banco padrão: `ponte_api`.
- Usuário padrão: `ponte_api`.
- Porta local padrão: `5434`.
- Volume Docker exclusivo: `ponte_api_postgres_data`.
- Banco de testes: `ponte_api_test`.

Não configure o `DATABASE_URL` para apontar ao banco do app original. Não reutilize o volume Docker do `ponte-servicos`. Mesmo que o PostgreSQL seja compartilhado como serviço instalado na máquina, use banco e usuário próprios para esta API.

## Pré-requisitos

- Node.js 26.13.1
- npm 11 ou superior
- Docker e Docker Compose, ou PostgreSQL 17 instalado
- Token de acesso do Juntos Se Faz Staging

## Configuração local

1. Instale as dependências na raiz:

   ```bash
   npm install
   ```

   Execute os comandos a partir da raiz do repositório.

2. Crie o arquivo de ambiente:

   ```bash
   cp .env.example .env
   ```

   No PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Configure as variáveis. Gere um segredo JWT com `openssl rand -base64 48`. Os valores de exemplo são apenas locais; nunca versione `.env` ou credenciais reais.

4. Inicie o PostgreSQL exclusivo do projeto:

   ```bash
   docker compose up -d postgres
   ```

5. Gere o Prisma Client e aplique as migrations existentes:

   ```bash
   npm run prisma:generate
   npm run prisma:migrate:deploy
   ```

6. Inicie a API:

   ```bash
   npm run start:dev
   ```

Base URL local: `http://localhost:3001/api/v1`.

Para criar uma migration durante desenvolvimento, utilize `npm run prisma:migrate:dev` e revise o SQL gerado antes de aplicá-lo em outros ambientes.

## Docker Compose

Com o `.env` configurado:

```bash
docker compose up --build
```

O Compose sobe PostgreSQL, aplica migrations e inicia a API. Para encerrar:

```bash
docker compose down
```

Para apagar os dados exclusivos deste projeto (operação destrutiva):

```bash
docker compose down -v
```

O volume nomeado é `ponte_api_postgres_data`; não execute comandos de remoção de volumes do Docker sem conferir o nome.

## Swagger / OpenAPI

Com a API em execução:

- Swagger UI: [http://localhost:3001/api/v1/docs](http://localhost:3001/api/v1/docs)
- OpenAPI JSON: [http://localhost:3001/api/v1/openapi.json](http://localhost:3001/api/v1/openapi.json)

Na interface Swagger, utilize **Authorize** para informar o JWT e testar as rotas protegidas. A UI carrega `swagger-ui-dist` via CDN; a especificação JSON é servida pela própria API.

## Autenticação e dados necessários

`POST /api/v1/auth/login` autentica contas já cadastradas e emite um JWT. O fluxo de pagamentos exige usuário ativo com papel `CLIENT` e contrato elegível pertencente a esse cliente.

Não há cadastro público de clientes nem criação de contratos nesta API: esses recursos estão fora do escopo do desafio. O seeder de desenvolvimento prepara somente as contas e perfis fictícios de CLIENT e PROVIDER; ele não cria contratos, pagamentos ou tentativas e não altera regras financeiras.

### Criar contas locais de demonstração

1. Copie `.env.example` para `.env` e configure `SEED_CLIENT_EMAIL`, `SEED_CLIENT_PASSWORD`, `SEED_PROVIDER_EMAIL` e `SEED_PROVIDER_PASSWORD`. Use senhas locais fortes, diferentes entre si e com pelo menos 12 caracteres.
2. Aplique as migrations e gere o Prisma Client:
   
   ```bash
   npm run prisma:generate
   npm run prisma:migrate:deploy
   ```

3. Execute explicitamente o seeder:

   ```bash
   npm run prisma:seed
   ```

O comando cria ou atualiza duas contas fictícias, com os perfis correspondentes. As senhas são armazenadas com Argon2id usando os parâmetros adotados pela aplicação. A execução é idempotente: não duplica os registros. Se um e-mail configurado já pertencer a uma conta de outro papel, o seeder interrompe a execução em vez de alterar o papel.

Por segurança, o seeder só executa com `NODE_ENV=development`, host PostgreSQL local (`localhost`, `127.0.0.1` ou `::1`) e banco `ponte_api` ou `ponte_api_test`. Ele nunca é executado automaticamente pelas migrations. Não configure essas variáveis em staging ou produção.

As credenciais ficam somente no arquivo `.env`, que não deve ser versionado. Os valores de `.env.example` são placeholders e precisam ser substituídos.

Para testar manualmente os endpoints de pagamento pelo Swagger, ainda será necessário preparar previamente um contrato elegível e seus registros de pagamento. Os testes automatizados de integração criam esse cenário temporário em `DATABASE_URL_TEST`, respeitando os relacionamentos e estados existentes; os dados são removidos ao final e não fazem parte do seeder de demonstração.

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
npm test
npm run typecheck
npm run build
npm run check
```

Os testes de integração devem usar exclusivamente `DATABASE_URL_TEST`, apontando para um PostgreSQL local e isolado cujo nome termine em `_test` (por exemplo, `ponte_api_test`). O teste falha se a variável estiver ausente, apontar para host remoto ou identificar o mesmo banco de `DATABASE_URL`.

`src/payments/payment.persistence.integration.spec.ts` prepara usuários, solicitação, proposta aceita, contrato e pagamentos temporários no banco de testes. Essa suíte de integração do serviço usa respostas simuladas determinísticas e não faz chamadas externas.

Para validar os endpoints HTTP com chamadas reais ao Juntos Se Faz Staging, existe uma suíte separada em `src/payments/payment-staging.e2e.spec.ts`. Ela sobe a aplicação NestJS, usa JWT, prepara fixtures apenas em `DATABASE_URL_TEST` e chama o gateway real para criar uma tentativa, solicitar recusa, criar uma retentativa e solicitar aprovação. Também verifica listagem, consulta individual e persistência no PostgreSQL. O teste é opt-in e nunca roda no `npm test` ou `npm run check` por padrão.

Configure no `.env` local `JUNTOS_SE_FAZ_API_TOKEN`, `DATABASE_URL` e `DATABASE_URL_TEST`; o banco de teste precisa existir, estar migrado, ser local e terminar em `_test`. No PowerShell, habilite explicitamente a suíte e execute:

```powershell
$env:RUN_JUNTOS_SE_FAZ_STAGING_E2E = "true"
npm run test:payments:staging
Remove-Item Env:RUN_JUNTOS_SE_FAZ_STAGING_E2E
```

No Bash:

```bash
RUN_JUNTOS_SE_FAZ_STAGING_E2E=true npm run test:payments:staging
```

**Atenção:** essa suíte cria transações simuladas no ambiente externo Staging. A limpeza remove somente os registros locais do banco `_test`; ela não apaga transações do gateway. Não execute repetidamente sem conferir o painel/ambiente Staging. Os testes não fazem reembolso nem usam dinheiro real.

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
