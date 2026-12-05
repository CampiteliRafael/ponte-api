# Ponte Payments API

API REST independente para criação e consulta de pagamentos, desenvolvida para o desafio técnico de Desenvolvedor Back-end Júnior.

A aplicação utiliza **NestJS, TypeScript, PostgreSQL e Prisma**, autenticação JWT e integração real com o **Juntos Se Faz Gateway em Staging**. O consumidor acessa diretamente a API; não há dependência de frontend ou BFF.

> **Importante:** todas as operações com o gateway são realizadas em Staging e são simuladas. Não movimentam dinheiro real. A criação de pagamentos e as ações de aprovação/recusa exigem um token válido do gateway configurado no backend.

## Comece aqui — executar localmente

Siga esta seção na ordem. Os comandos são executados na raiz do repositório.

### Pré-requisitos

- Node.js **26.13.1** e npm **11+**.
- Docker Desktop com Docker Compose v2 (ou PostgreSQL 17 instalado).
- Credencial de acesso ao Juntos Se Faz Staging para testar operações de pagamento.
- Git.

### 1. Baixar o projeto e instalar dependências

```bash
git clone https://github.com/CampiteliRafael/ponte-api.git
cd ponte-api
npm install
```

### 2. Criar o arquivo de ambiente

Linux/macOS:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Abra o arquivo `.env` e substitua os placeholders:

| Variável | O que configurar |
|---|---|
| `POSTGRES_PASSWORD` | Senha local do PostgreSQL. Use a mesma senha na `DATABASE_URL`. |
| `DATABASE_URL` | Conexão com o banco local `ponte_api`. |
| `DATABASE_URL_TEST` | Conexão com o banco local separado `ponte_api_test`. |
| `JWT_SECRET` | Segredo aleatório com pelo menos 32 bytes. |
| `SEED_CLIENT_EMAIL` / `SEED_CLIENT_PASSWORD` | Credenciais locais da conta CLIENT de demonstração. Senha com 12+ caracteres. |
| `SEED_PROVIDER_EMAIL` / `SEED_PROVIDER_PASSWORD` | Credenciais locais da conta PROVIDER de demonstração. Senha com 12+ caracteres. |
| `SEED_DEMO_PAYMENT_ENABLED` | Mantenha `false`; altere para `true` somente para criar os dados sintéticos da demonstração manual. |
| `JUNTOS_SE_FAZ_API_TOKEN` | Token privado do ambiente Staging fornecido pelo gateway. |
| `AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION` / `AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64` | Versão e chave HMAC usadas para proteger identificadores de autenticação; mantenha os valores locais do `.env.example` apenas para desenvolvimento. |
| `AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION` / `AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64` | Chave anterior opcional para rotação. |
| `TRUSTED_PROXY_CIDRS` | CIDRs de proxies confiáveis; deixe vazio em desenvolvimento local sem proxy reverso. |

Gere um JWT secret, por exemplo:

```bash
openssl rand -base64 48
```

Não compartilhe nem versione o arquivo `.env`. Nunca coloque o token do gateway em requisições feitas pelo navegador/Swagger: ele é utilizado exclusivamente pelo backend.

### 3. Subir o PostgreSQL

Com Docker:

```bash
docker compose up -d postgres
```

O PostgreSQL fica disponível somente em `127.0.0.1:5434`, com banco e volume exclusivos deste projeto.

Crie também o banco separado usado pelos testes automatizados:

```bash
docker compose exec -T postgres psql -U ponte_api -d ponte_api -c "CREATE DATABASE ponte_api_test OWNER ponte_api;"
```

Se o banco já existir, o PostgreSQL informará o conflito; nesse caso, não é necessário criá-lo novamente.

### 4. Gerar o Prisma Client e aplicar as migrations

```bash
npm run prisma:generate
npm run prisma:migrate:deploy
```

Aplique as migrations também ao banco de testes.

Linux/macOS:

```bash
DATABASE_URL="postgresql://ponte_api:SUA_SENHA@localhost:5434/ponte_api_test?schema=public" npm run prisma:migrate:deploy
```

Windows PowerShell:

```powershell
$env:DATABASE_URL = "postgresql://ponte_api:SUA_SENHA@localhost:5434/ponte_api_test?schema=public"
npm run prisma:migrate:deploy
$env:DATABASE_URL = "postgresql://ponte_api:SUA_SENHA@localhost:5434/ponte_api?schema=public"
```

Substitua `SUA_SENHA` pela mesma senha configurada no `.env`. O banco de testes deve ser local, isolado e terminar em `_test`. Nunca aponte testes para um banco com dados importantes.

### 5. Criar os usuários de demonstração

Confirme no `.env` as quatro variáveis `SEED_CLIENT_*` e `SEED_PROVIDER_*`, depois execute:

```bash
npm run prisma:seed
```

O comando cria/atualiza somente as contas fictícias e seus perfis. Ele exige `NODE_ENV=development`, banco local permitido e e-mails distintos. Não cria contratos, pagamentos ou tentativas.

### 6. Preparar um contrato e pagamento fictícios para testar pelo Swagger

Para que uma pessoa que acabou de clonar o projeto consiga executar o fluxo manualmente, existe um segundo seeder, separado e explicitamente opt-in.

1. No `.env`, altere `SEED_DEMO_PAYMENT_ENABLED=false` para `SEED_DEMO_PAYMENT_ENABLED=true`.
2. Execute:

   ```bash
   npm run prisma:seed:demo-payment
   ```

3. O terminal exibirá o e-mail do cliente e o ID do contrato criado. O pagamento inicial ficará disponível para a conta CLIENT configurada em `SEED_CLIENT_EMAIL`.
4. Depois da execução, volte `SEED_DEMO_PAYMENT_ENABLED` para `false`.

Esse comando **não chama o gateway**. Cria apenas dados sintéticos no banco local `ponte_api`: solicitação fictícia, proposta aceita, contrato em `AWAITING_INITIAL_PAYMENT` e pagamento inicial pendente de R$ 100,00. É idempotente e não sobrescreve estados financeiros existentes. Por segurança, recusa banco remoto, banco de testes e qualquer ambiente diferente de `NODE_ENV=development`.

### 7. Iniciar a API

```bash
npm run start:dev
```

A API estará disponível em:

- Base URL: [http://localhost:3001/api/v1](http://localhost:3001/api/v1)
- Health check: [http://localhost:3001/api/v1/health/database](http://localhost:3001/api/v1/health/database)
- **Swagger UI:** [http://localhost:3001/api/v1/docs](http://localhost:3001/api/v1/docs)
- OpenAPI JSON: [http://localhost:3001/api/v1/openapi.json](http://localhost:3001/api/v1/openapi.json)

Mantenha o terminal aberto enquanto testa a API. Para encerrar, pressione `Ctrl+C`.

## Teste manual completo pelo Swagger

Com a API em execução, abra [Swagger UI](http://localhost:3001/api/v1/docs). O Swagger permite executar as chamadas HTTP diretamente.

### 1. Fazer login

Localize `POST /auth/login`, clique em **Try it out** e envie as credenciais definidas em `SEED_CLIENT_EMAIL` e `SEED_CLIENT_PASSWORD`:

```json
{
  "email": "client@example.test",
  "password": "SUA_SENHA_LOCAL"
}
```

Copie o campo `accessToken` da resposta.

### 2. Autorizar as rotas protegidas

Clique em **Authorize** no topo do Swagger e informe o JWT retornado pelo login. Se a janela solicitar apenas o valor do token, cole o `accessToken` sem adicionar `Bearer `; o Swagger configura o esquema HTTP Bearer.

### 3. Consultar os pagamentos disponíveis

Execute `GET /payments`. O pagamento inicial sintético criado pelo seeder deve aparecer com:

- `stage: INITIAL`
- `status: PENDING`
- `amountCents: 10000`

Anote o `id` do pagamento. Se a lista estiver vazia, confirme que executou o seeder de demonstração com a conta CLIENT correta.

### 4. Criar uma tentativa real no gateway Staging

Confirme que `JUNTOS_SE_FAZ_API_TOKEN` está preenchido no `.env` e reinicie a API após alterar variáveis de ambiente.

Execute `POST /payments` com o contrato informado pelo seeder:

```json
{
  "contractId": "COLE_AQUI_O_CONTRACT_ID_EXIBIDO_PELO_SEEDER",
  "stage": "INITIAL",
  "method": "PIX"
}
```

A resposta contém o ID da tentativa (`id`). A chamada é encaminhada ao gateway real de Staging e a tentativa é persistida no PostgreSQL. Não envie valor ou status: esses campos são controlados pelo backend.

### 5. Consultar pagamento e tentativa

Execute novamente `GET /payments` ou `GET /payments/{paymentId}`. Use o ID do pagamento anotado na etapa 3 e identifique o ID da tentativa retornado na etapa 4.

### 6. Simular aprovação ou recusa no Staging

Para aprovar, execute `POST /payments/{paymentId}/attempts/{attemptId}/simulate-approval`.

Para recusar, execute `POST /payments/{paymentId}/attempts/{attemptId}/simulate-decline`.

Essas rotas solicitam a ação ao gateway Staging; não alteram o estado financeiro por decisão arbitrária do cliente. Se a tentativa for recusada, uma nova tentativa pode ser criada em `POST /contracts/{contractId}/payments/{stage}/attempts`, com `{"method":"PIX"}`.

A aprovação da etapa INITIAL atualiza o contrato conforme a regra de domínio existente. Para preservar a demonstração, execute apenas uma das ações para a tentativa pendente. As operações externas ficam registradas no ambiente Staging e não são removidas quando dados locais forem recriados.

> Se não houver token Staging, ainda é possível iniciar a API, autenticar, consultar os dados locais e explorar os contratos no Swagger. A criação de tentativas e as ações de aprovação/recusa dependem da credencial externa válida.

## Executar tudo com Docker Compose

Como alternativa ao modo de desenvolvimento local, depois de configurar o `.env` (incluindo `POSTGRES_PASSWORD`, `JWT_SECRET`, `AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION` e `AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64`):

```bash
docker compose up --build
```

O Compose sobe o PostgreSQL, aplica as migrations e inicia a API. A API fica em [http://localhost:3001](http://localhost:3001) e o Swagger em [http://localhost:3001/api/v1/docs](http://localhost:3001/api/v1/docs).

Para encerrar sem apagar dados:

```bash
docker compose down
```

Para apagar o volume do PostgreSQL deste projeto (operação destrutiva):

```bash
docker compose down -v
```

O Compose não executa seeders automaticamente. Para criar usuários e dados de demonstração, execute os comandos de seed no ambiente local Node.js com o banco do Compose em execução.

## Escopo e endpoints

A API expõe somente os recursos de autenticação, health check e pagamentos. Não há cadastro público de usuários, criação de solicitações ou contratos.

| Método | Rota | Autenticação | Finalidade |
|---|---|---|---|
| GET | `/` | Não | Liveness |
| GET | `/health/database` | Não | Health check PostgreSQL |
| POST | `/auth/login` | Não | Login e emissão de JWT |
| GET | `/auth/me` | JWT | Identidade autenticada |
| POST | `/payments` | JWT | Criar tentativa para etapa existente |
| POST | `/contracts/:contractId/payments/:stage/attempts` | JWT | Criar/repetir tentativa |
| GET | `/payments` | JWT | Histórico paginado e filtrado |
| GET | `/payments/:paymentId` | JWT | Consultar pagamento e tentativas |
| POST | `/payments/:paymentId/attempts/:attemptId/simulate-approval` | JWT | Solicitar aprovação simulada ao gateway |
| POST | `/payments/:paymentId/attempts/:attemptId/simulate-decline` | JWT | Solicitar recusa simulada ao gateway |

### Regras importantes do fluxo

- O cliente autenticado precisa ser o titular do contrato.
- O contrato precisa estar no estado correspondente à etapa de pagamento.
- A etapa INITIAL e a etapa FINAL respeitam os prazos e as transições existentes.
- O backend calcula o valor em centavos; o cliente não pode enviar valor ou status.
- Uma tentativa pendente precisa ser concluída antes de uma nova tentativa.
- Somente o gateway Staging confirma aprovação ou recusa.
- Prestadores não podem consultar ou gerenciar pagamentos dos clientes.

## Integração Juntos Se Faz

- Ambiente utilizado: **Staging**.
- Base URL: `https://www.juntosefaz.com.br/gateway/api/v1`.
- Autenticação externa por Bearer token, armazenado somente no backend em `JUNTOS_SE_FAZ_API_TOKEN`.
- Timeout de 15 segundos e validação da resposta recebida.
- As transações são simuladas e não movimentam dinheiro real.

Não declaramos webhooks, reembolsos reais ou processamento de pagamentos em produção como funcionalidades entregues.

## Testes automatizados e qualidade

Os testes automatizados devem ser executados depois de instalar as dependências, gerar o Prisma Client e aplicar as migrations nos dois bancos, conforme a seção inicial. **Nunca configure `DATABASE_URL_TEST` para apontar ao banco de desenvolvimento ou a um banco com dados importantes.** Os testes de integração verificam que o banco de testes é local, tem nome terminado em `_test` e é diferente do banco principal; a suíte falha quando a configuração está ausente ou insegura.

Execute os comandos separadamente para identificar a etapa que falhar:

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

Ou execute a sequência completa de qualidade:

```bash
npm run check
```

**Resultado esperado:** cada comando termina com código de saída `0`; no Vitest, os testes executados devem aparecer como `passed`, sem `failed`. Um teste `skipped` foi ignorado e não representa cobertura aprovada. A quantidade de testes pode variar conforme a configuração local, principalmente pela disponibilidade opcional do Redis. O CI também executa validação do Compose, build da imagem e smoke test HTTP do container.

Valide também o schema Prisma quando alterar modelos ou migrations:

```bash
npm run prisma:validate
```

A suíte `payment.persistence.integration.spec.ts` prepara fixtures temporárias no banco `ponte_api_test` e utiliza respostas determinísticas do gateway para validar persistência, tentativas e regras do serviço. Ela **não** realiza chamadas externas ao Juntos Se Faz. Os testes removem suas próprias fixtures ao terminar.

### Teste opcional do worker com Redis

O projeto mantém um worker de retenção de autenticação baseado em BullMQ/Redis, mas o Redis não faz parte do fluxo de pagamentos e não é iniciado pelo `compose.yaml`. O teste `auth-retention.worker.integration.spec.ts` é executado somente quando `REDIS_URL` está configurada e o Redis está acessível; sem essa variável, o Vitest o marca como `skipped`. Portanto, um teste ignorado não deve ser contado como aprovado. Esse teste complementar não substitui nem bloqueia os testes de pagamento.

### Teste E2E com gateway Staging real

A suíte `src/payments/payment-staging.e2e.spec.ts` sobe o NestJS, chama os endpoints HTTP reais e conversa com o gateway Staging sem mock. Ela verifica a proteção das rotas sem JWT e, usando um JWT de teste emitido diretamente pelo serviço de tokens, cobre criação, consulta, recusa, retentativa, aprovação e persistência. Ela não é um teste do fluxo de login por senha (`POST /auth/login`); esse endpoint deve ser validado separadamente pelo roteiro manual do Swagger ou pelos testes próprios de autenticação.

É opt-in, não roda em `npm test` nem em `npm run check`, pois cria transações externas reais no ambiente de testes do gateway.

PowerShell:

```powershell
$env:RUN_JUNTOS_SE_FAZ_STAGING_E2E = "true"
npm run test:payments:staging
Remove-Item Env:RUN_JUNTOS_SE_FAZ_STAGING_E2E
```

Linux/macOS:

```bash
RUN_JUNTOS_SE_FAZ_STAGING_E2E=true npm run test:payments:staging
```

A suíte exige `RUN_JUNTOS_SE_FAZ_STAGING_E2E=true`, `JUNTOS_SE_FAZ_API_TOKEN`, `DATABASE_URL` e `DATABASE_URL_TEST`. O banco indicado por `DATABASE_URL_TEST` precisa ser local, terminar em `_test`, ser diferente do banco principal e estar migrado. A suíte cria suas próprias fixtures temporárias nesse banco isolado e sobe uma instância NestJS em uma porta local aleatória; não usa o contrato criado pelo seeder manual. O teste remove apenas as fixtures locais; não apaga as transações criadas no gateway. Evite execuções repetidas sem necessidade.

## Segurança

- Segredos e credenciais são configurados por ambiente e não versionados.
- JWT HS256, expiração curta e validação de usuário ativo.
- Senhas armazenadas com Argon2id.
- Controles progressivos contra tentativas abusivas de login.
- Autorização por titularidade do pagamento.
- Valores e estados financeiros controlados pelo backend.
- Timeout e validação das respostas do gateway.
- Erros não expõem tokens, SQL ou stack traces.
- Portas do Compose vinculadas ao loopback por padrão.

## Uso de inteligência artificial

ChatGPT foi utilizado como apoio à análise dos requisitos, planejamento da adaptação, implementação, revisão e documentação. Seu uso foi auxiliar: o código e as decisões técnicas devem ser compreendidos e explicados pelo candidato. As alterações foram revisadas e validadas por formatação, lint, verificação de tipos, testes automatizados, build e CI. Os testes E2E com o gateway real são executados separadamente e de forma opt-in, pois criam operações no ambiente Staging.

## Tecnologias e arquitetura

- Node.js 26.13.1, npm 11+, TypeScript 6 e NestJS 12.
- PostgreSQL 17 e Prisma 7 com adapter PostgreSQL.
- JWT HS256, Argon2id, Vitest e Docker Compose.
- Integração HTTP com Juntos Se Faz Staging.

A API segue separação por responsabilidades: controllers HTTP, serviços de aplicação/domínio, serviço de integração com gateway, camada Prisma e documentação OpenAPI. O repositório é independente do frontend e do BFF do projeto original.

## Estrutura principal

```text
prisma/       # Schema, migrations e seeders locais
src/
  auth/       # Autenticação e JWT
  payments/   # Pagamentos, gateway e consultas
  docs/       # OpenAPI JSON e Swagger UI
  health/     # Health checks
  prisma/     # Cliente e conexão PostgreSQL
compose.yaml
.env.example
README.md
```

## Limitações conhecidas

- Cadastro público e criação de contratos não fazem parte desta API; o seeder opcional prepara os dados locais para demonstração.
- A integração entregue é exclusivamente Staging/simulada.
- Swagger UI carrega seus assets de uma CDN; o documento OpenAPI JSON é servido localmente.
- Não há deploy público configurado.
