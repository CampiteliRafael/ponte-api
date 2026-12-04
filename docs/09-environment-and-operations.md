# Guia de Ambiente e Operação

 > Status: FEAT-001 e FEAT-002 concluídas; FEAT-003 em andamento. Nesta branch foram adicionados cadastro/login, sessões persistidas e auditadas, CSRF/Origin, proteção progressiva, BFF Next.js, autenticação interna da API, bloqueio/desbloqueio administrativo auditado e limpeza recorrente via BullMQ/Redis. A CI Linux `46332834489` passou no SHA `d0b9b87ca8e19d249cc37fb328c4c8d533f56ae8`: migrations PostgreSQL, Prisma generate, format, lint, typecheck, 175 testes em 29 arquivos e build.

## 1. Objetivo

Documentar como preparar, configurar, executar, testar e diagnosticar a aplicação localmente e em ambientes de validação.

## 2. Organização do repositório e workspace

O repositório utiliza pnpm workspaces com a seguinte organização:
- `apps/web`: aplicação Next.js.
- `apps/api`: API NestJS (estrutura inicial criada; instalação local, typecheck, build e smoke test HTTP validados).
- `packages/shared`: opcional, somente para código compartilhado que tenha consumidores reais nos dois lados.

O workspace centraliza a instalação e a coordenação de scripts, mas cada aplicação mantém suas responsabilidades e configurações. O `pnpm-workspace.yaml` e o manifesto raiz `package.json` foram incorporados à branch `main` pela PR #4, com pnpm 12.18.0 e Node.js 26.13.1. A aplicação web foi criada com Next.js 16.4.6, React 19.x e TypeScript. A API foi estruturada com NestJS 12.6.3, CLI 12.0.15 e TypeScript 6.0.3, utilizando ESM/NodeNext e Node.js 26.13.1. A aplicação web foi instalada e validada localmente com pnpm 12.18.0: typecheck e build de produção aprovados, além de servidor de desenvolvimento iniciado com resposta `GET / 200`. A API também foi instalada no workspace e validada localmente: typecheck e build aprovados, e `GET http://localhost:3001/api/v1` retornou `service=ponte-servicos-api` e `status=ok`. O lockfile raiz `pnpm-lock.yaml` está versionado. Em 2026-11-28, `pnpm install --frozen-lockfile` passou com pnpm 12.18.0, reconhecendo os 3 projetos do workspace.

## 3. Ambientes

| Ambiente | Finalidade | Dados |
|---|---|---|
| Local | Desenvolvimento individual | Dados sintéticos |
| Teste automatizado | Testes unitários, integração e E2E | Banco isolado e fixtures sintéticas |
| Staging do gateway | Validar chamadas externas simuladas | Dados fictícios; sem dinheiro real |
| Produção | Fora do escopo desta entrega | Não utilizar credenciais nem processar pagamentos reais |

### 3.1. Ambiente canônico de desenvolvimento e validação

O ambiente de referência do projeto é **Linux**, alinhado à execução da aplicação em containers Docker. O Windows pode ser utilizado como estação de trabalho, mas não é o ambiente canônico para validar dependências nativas, scripts de shell, permissões, caminhos ou comportamento dos containers.

- Usar Node.js `26.13.1` e pnpm `12.18.0`, conforme os manifests do workspace.
- Instalar dependências e gerar binários nativos dentro do ambiente Linux de validação. Não compartilhar `node_modules` entre sistemas operacionais ou arquiteturas.
- Preferir Docker/Compose para serviços de infraestrutura e, quando disponíveis, para validar as próprias aplicações em containers.
- Se Docker não estiver disponível, testes Linux executados diretamente no host podem servir como validação parcial; testes de container, integração dependente de serviços e smoke tests Docker devem permanecer pendentes até serem executados.
- Mudanças em `package.json`, `pnpm-lock.yaml`, Dockerfiles, Compose, scripts ou runtime exigem reinstalação/validação reproduzível no ambiente Linux.
- Compatibilidade com Windows deve ser verificada quando houver requisito explícito, mas não substitui a validação Linux.

Para o fluxo assistido por IA, aplicar o procedimento GitHub-first da seção 4.5 de [Diretrizes de Desenvolvimento](11-development-guidelines.md): o GitHub é a fonte de verdade, as alterações são feitas em branches remotas e a CI oficial valida o commit da Pull Request. O ambiente Linux descrito nesta seção continua sendo a referência para desenvolvimento local realizado pelo responsável ou por colaboradores; ele não cria uma obrigação de ZIP ou clone local para o assistente.

## 4. Variáveis de ambiente

O arquivo `.env.example` contém somente placeholders. Copie-o para `.env` e substitua a senha local antes de iniciar os serviços. O arquivo `.env` é ignorado pelo Git.

Variáveis:
- `POSTGRES_DB`: nome do banco local no container.
- `POSTGRES_USER`: usuário local do PostgreSQL.
- `POSTGRES_PASSWORD`: senha local obrigatória para inicialização.
- `POSTGRES_PORT`: porta publicada no loopback; padrão 5432.
- `DATABASE_URL`: conexão do Prisma com PostgreSQL, carregada pela API a partir do arquivo `.env` na raiz do monorepo.
- `DATABASE_URL_TEST`: conexão opcional para os testes de integração PostgreSQL, obrigatoriamente apontando para um banco dedicado diferente de `DATABASE_URL`.
- `JUNTOS_SE_FAZ_API_TOKEN`: token Bearer do Staging, somente no backend.
- `API_INTERNAL_SHARED_SECRET`: segredo aleatório com pelo menos 32 caracteres, compartilhado entre a API e o servidor Next.js; configure no `.env` raiz e em `apps/web/.env.local`, sem versionar o valor real.
- `API_INTERNAL_URL`: URL interna base da API NestJS, exclusiva do servidor Next.js (ex.: `http://127.0.0.1:3001` local); em produção deve usar HTTPS e nunca receber prefixo `NEXT_PUBLIC_`.
- `BFF_TRUSTED_INGRESS`: manter `false` por padrão; definir `true` somente quando o proxy/ingress à frente do Next.js sobrescrever/anexar o IP real do cliente.
- `REDIS_PASSWORD`: senha obrigatória do Redis local no Compose.
- `REDIS_PORT`: porta local publicada do Redis; padrão 6379.
- `REDIS_URL`: conexão do worker BullMQ com Redis; use `redis://` local e `rediss://` com TLS em ambientes gerenciados.
- `AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION` e `AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64`: versão pública e segredo Base64 da chave HMAC ativa para identificadores de autenticação.
- `AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION` e `AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64`: par opcional da chave anterior, usado somente durante a compatibilidade de rotação. Configure as duas variáveis juntas ou nenhuma.
- `TRUSTED_PROXY_CIDRS`: lista opcional, separada por vírgulas, de CIDRs dos proxies reversos explicitamente confiáveis. Ausente/vazia significa não confiar em nenhum proxy e ignorar cabeçalhos encaminhados.

Não exponha URLs de conexão nem tokens em variáveis públicas do frontend, logs, commits ou evidências.

### Atualização de ambientes locais após a renomeação para Ponte

O arquivo `.env` é local e ignorado pelo Git; atualizar o clone ou fazer `git pull`
não altera esse arquivo. Se ele foi criado antes da renomeação, revise os valores
antes de iniciar a nova versão:

- Para um ambiente novo, use os valores `ponte_servicos` e
  `ponte_servicos_test` do novo `.env.example`.
- Para continuar usando um volume PostgreSQL já existente, mantenha
  `POSTGRES_DB`, `POSTGRES_USER`, `DATABASE_URL` e `DATABASE_URL_TEST`
  apontando para o banco/usuário que já existem. O nome interno do banco não
  precisa acompanhar a marca do produto.
- As variáveis `POSTGRES_DB` e `POSTGRES_USER` da imagem oficial PostgreSQL
  são aplicadas somente quando o diretório de dados é inicializado pela primeira
  vez. Alterá-las em um volume existente não renomeia o usuário nem cria outro
  banco. Uma migração de banco/usuário exige procedimento explícito, backup e
  validação da restauração.
- Não use `docker compose down -v` para resolver divergências de nomes: isso
  remove os volumes e os dados locais.

## 5. Docker e Docker Compose

A composição inicia PostgreSQL e Redis. PostgreSQL atende à persistência da aplicação; Redis atende ao worker BullMQ de retenção da FEAT-003.

O arquivo `compose.yaml` define PostgreSQL `17-alpine` e Redis `7-alpine`, ambos com healthcheck, volumes nomeados (`postgres_data` e `redis_data`) e portas publicadas somente em `127.0.0.1`. PostgreSQL exige `POSTGRES_PASSWORD`; Redis exige `REDIS_PASSWORD`, persiste com AOF e usa `maxmemory-policy noeviction`. Copie `.env.example` para `.env` e substitua as senhas de exemplo. Essas credenciais são exclusivamente para desenvolvimento local.

Comandos na raiz do repositório:

```bash
cp .env.example .env
# Edite .env e substitua POSTGRES_PASSWORD
docker compose config
docker compose up -d postgres redis
docker compose ps
docker compose logs -f postgres redis
docker compose down
```

No PowerShell, use `Copy-Item .env.example .env` para copiar o arquivo. `docker compose down` preserva o volume; `docker compose down -v` remove também os dados locais e deve ser usado somente quando essa limpeza for intencional.

Em 2026-11-28, `docker compose config` foi validado. A primeira inicialização falhou ao vincular `127.0.0.1:5432` com erro de acesso ao socket no Windows. Após configurar `POSTGRES_PORT=5433` no `.env` e ajustar a porta correspondente na `DATABASE_URL`, `docker compose up -d postgres` iniciou o container e `docker compose ps` confirmou o estado `Up (healthy)` em `127.0.0.1:5433`. A persistência foi validada em 2026-11-28: um registro temporário sobreviveu a `docker compose restart postgres` e também a `docker compose down` seguido de `docker compose up -d postgres`. Após a consulta confirmar o marcador `persisted-after-down`, a tabela temporária foi removida. O comando `docker compose down -v` não foi executado por ser destrutivo; ele remove também o volume nomeado e deve ser usado somente quando a exclusão dos dados locais for intencional.

Requisitos para a evolução do Compose:
- Healthchecks para cada serviço que suportar.
- Redis acessível somente pelos serviços internos que precisarem publicar ou consumir jobs; não expor a porta publicamente por padrão.
- Volumes nomeados para persistência local.
- Configuração por variáveis de ambiente.
- Nenhum segredo embutido na imagem ou no arquivo Compose.
- Serviços com versões controladas.
- Separar criação de migrações em desenvolvimento da aplicação controlada de migrações versionadas.

Redis está configurado como infraestrutura do BullMQ. O worker de retenção usa a fila `auth-retention`, scheduler estável com execução inicial imediata e recorrência horária, concorrência 1, cinco tentativas com backoff exponencial e retenção limitada dos jobs concluídos/falhos. Cada execução limpa até 500 registros por tabela em uma transação; execuções subsequentes drenam o backlog sem excluir estados/sessões ativos. Execute `pnpm --filter @ponte-servicos/api build` antes de `pnpm --filter @ponte-servicos/api worker:retention`; em produção, mantenha o worker como processo separado da API e configure `REDIS_URL` com autenticação e TLS. Caracteres especiais na senha devem ser percent-encoded na URL. Não adicionar outros serviços sem requisito concreto.

## 6. Persistência e migrações

- PostgreSQL será o banco relacional da aplicação.
- Prisma ORM 7.10.1 será utilizado como camada de acesso tipada aos dados, com `@prisma/adapter-pg` e driver `pg`.
- Prisma Migrate será utilizado para criar e versionar migrações.
- O schema inicial fica em `apps/api/prisma/schema.prisma`; o cliente gerado fica em `apps/api/src/generated/prisma` e não deve ser editado manualmente.
- A configuração `apps/api/prisma7.config.ts` carrega `DATABASE_URL` do `.env` na raiz do monorepo sem imprimir a URL.
- O schema Prisma deverá permanecer versionado no repositório.
- Migrações geradas deverão ser revisadas antes de serem aplicadas e commitadas.
- Alterações destrutivas deverão considerar dados existentes e estratégia segura de evolução.
- Constraints, índices, transações e tipos monetários deverão refletir as invariantes documentadas do domínio.
- O ambiente de testes de integração deverá utilizar banco isolado, sem dados reais.

O Docker Compose e o exemplo de variáveis foram adicionados e validados na TASK-005. Na TASK-006, a validação do schema e a geração do Prisma Client foram executadas com sucesso em 2026-11-28; o lifecycle do serviço foi coberto por testes unitários e as verificações de qualidade passaram. A TASK-007 adiciona a verificação técnica HTTP e os testes usando `DATABASE_URL_TEST`. A TASK-008 configura a mesma separação de bancos no GitHub Actions. Não foram criados modelos ou migrações artificiais.

### Banco dedicado para testes de integração

A TASK-007 utiliza `DATABASE_URL_TEST` para iniciar a API contra um banco PostgreSQL de testes separado do banco de desenvolvimento. A TASK-008 cria a base equivalente `ponte_servicos_test` no serviço PostgreSQL efêmero da CI, mantendo `ponte_servicos` como base principal do job. Crie a base uma única vez no container local (ajuste o usuário se tiver alterado `POSTGRES_USER`):

```powershell
docker compose exec postgres createdb -U ponte_servicos ponte_servicos_test
```

Adicione ao `.env` local uma variável `DATABASE_URL_TEST` com o mesmo host, porta e credenciais locais de `DATABASE_URL`, mas apontando para o banco `ponte_servicos_test`. Exemplo de formato:

```text
DATABASE_URL_TEST=postgresql://<usuario>:<senha>@localhost:<porta>/ponte_servicos_test?schema=public
```

Execute o teste HTTP de integração:

```powershell
pnpm exec vitest run apps/api/src/health/database-health.integration.spec.ts
```

O teste valida que o banco indicado por `DATABASE_URL_TEST` é diferente do banco indicado por `DATABASE_URL`. Se a variável de teste não estiver configurada, o teste será ignorado; isso não comprova conectividade real. Nunca compartilhe o conteúdo do arquivo `.env`.

## 7. Comandos operacionais

Pré-requisitos aprovados:
- Node.js 26.13.1.
- pnpm 12.18.0.

Na raiz do repositório, após a geração/atualização do lockfile e a instalação das dependências, as aplicações disponibilizam:
- `pnpm --filter @ponte-servicos/web dev`: inicia o servidor de desenvolvimento.
- `pnpm --filter @ponte-servicos/web typecheck`: verifica os tipos TypeScript.
- `pnpm --filter @ponte-servicos/web build`: gera o build de produção.
- `pnpm --filter @ponte-servicos/web start`: inicia o servidor de produção após o build.

A API também disponibiliza os comandos Prisma abaixo, executados a partir da raiz do monorepo:
```bash
pnpm --filter @ponte-servicos/api prisma:validate
pnpm --filter @ponte-servicos/api prisma:generate
pnpm --filter @ponte-servicos/api prisma:migrate:dev
pnpm --filter @ponte-servicos/api prisma:migrate:deploy
```

A validação do schema e a geração do cliente devem ser executadas após alterações no schema. A geração não exige conexão com o PostgreSQL.

Use `prisma:migrate:dev` somente no ambiente de desenvolvimento para criar e revisar migrations a partir de alterações intencionais no schema. Revise os arquivos gerados antes de versioná-los. Use `prisma:migrate:deploy` para aplicar migrations já versionadas em um ambiente controlado; esse comando não cria migrations. Não use `migrate reset` como rotina e nunca execute comandos destrutivos em bancos compartilhados ou de produção.

Nesta etapa, o schema ainda não possui modelos persistentes. Portanto, não execute `migrate dev` para gerar migration vazia, não crie tabelas artificiais e não aplique migrations. A primeira migration deverá acompanhar a primeira entidade persistente aprovada. O teste de integração da TASK-007 usa apenas `SELECT 1`, sem depender de migrations.

Os comandos `dev`, `typecheck` e `build` da aplicação web foram executados localmente. Evidências registradas na TASK-002: typecheck e build concluídos sem erros; servidor de desenvolvimento pronto e rota `/` respondendo HTTP 200. A API possui os scripts abaixo, já executados localmente sem erros:

```bash
pnpm --filter @ponte-servicos/api start:dev
pnpm --filter @ponte-servicos/api typecheck
pnpm --filter @ponte-servicos/api build
```

O endpoint `GET http://localhost:3001/api/v1` foi validado localmente (TASK-003). A instalação determinística do workspace foi validada em 2026-11-28 com `pnpm install --frozen-lockfile` (TASK-001).

### Scripts comuns de qualidade

Na raiz do workspace, foram declarados os seguintes scripts:
- pnpm format: aplica Prettier nos arquivos suportados.
- pnpm format:check: verifica formatação sem modificar arquivos.
- pnpm lint: executa ESLint nos arquivos TypeScript.
- pnpm typecheck: verifica tipos das aplicações web e API.
- pnpm test: executa a suíte Vitest.
- pnpm test:unit: alias da suíte unitária.
- pnpm build: gera os builds web e API.
- pnpm check: executa format:check, lint, typecheck, test e build em sequência.

Em 2026-11-28, os comandos `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build` foram executados localmente sem erros. O teste Vitest inicial passou (1 arquivo, 1 teste). A instalação frozen também passou; a CI executou com sucesso no GitHub Actions (run #15, commit `0d1cc7f`).

## 8. Diagnóstico

Documentar sintomas, causas prováveis e procedimentos seguros para:
- Porta em uso.
- Serviço indisponível ou healthcheck falhando.
- Banco sem migrações.
- Prisma Client desatualizado em relação ao schema.
- Falha ao conectar com PostgreSQL ou URL de conexão inválida.
- Falha ao conectar com Redis ou URL de conexão inválida.
- Jobs acumulados, falhas de worker ou tentativas repetidas.
- Variável obrigatória ausente.
- Falha de autenticação com o Staging.
- Timeout ou limite de requisições do gateway.
- Dependências/lockfile inconsistentes.
- Testes falhando por estado residual.

Nunca resolver falhas removendo validações ou desativando testes sem registrar a razão e o impacto.

## 9. Segredos e dados

- Não versionar arquivos `.env` reais.
- Manter `.env.example` sem segredos.
- Não registrar tokens ou URLs com credenciais em logs e relatórios.
- Utilizar dados fictícios.
- Rotacionar credenciais se houver exposição.
- Não usar credenciais de produção.

## 10. Atualização

Toda mudança de runtime, dependência, serviço, variável, porta, migração ou comando deve atualizar este guia e o README no mesmo ciclo.

## 11. Decisões complementares de comunicação e configuração

As seguintes configurações foram aprovadas para orientar a implementação:

- A API NestJS não será exposta publicamente no MVP; deverá ser acessível ao Next.js pela rede interna.
- Next.js → NestJS utilizará credencial interna configurada por variável de ambiente, nunca exposta ao cliente, registrada em logs ou versionada.
- A URL interna da API e a credencial de comunicação serão configurações exclusivas do servidor.
- Timeout padrão entre BFF e API: 15 segundos.
- Limite geral de corpo das requisições: 1 MB. Uploads de anexos exigirão limites próprios definidos na implementação.
- Cookie: `HttpOnly`, `SameSite=Lax`, `Path=/`, sem `Domain`; `Secure` em produção/HTTPS e desativado somente para desenvolvimento HTTP local.
- Allowlist de `Origin` explícita por ambiente; não usar curingas.
- O BFF deverá preservar os cabeçalhos/cookies necessários ao contrato de sessão e CSRF e remover cabeçalhos hop-by-hop ou não confiáveis.
- Rate limiting geral: 100 requisições por minuto por IP; controles específicos de autenticação e tokens são independentes.
- Verificação de e-mail e recuperação de senha permanecem desativadas e somente simuladas. Não criar mecanismos locais de disponibilização de links/tokens, endpoints de depuração ou envio de e-mails.

A configuração `TRUSTED_PROXY_CIDRS` é lida no startup da API e validada; CIDR inválido impede a inicialização. O middleware HTTP usa o endereço do socket e só considera `Forwarded`/`X-Forwarded-For` quando o peer imediato pertence à allowlist. Não configure redes amplas sem confirmar que todos os hosts do intervalo são proxies sob controle operacional.


### PostgreSQL no GitHub Actions

A TASK-008 adiciona um serviço `postgres:17-alpine` ao job de qualidade. O workflow aguarda o healthcheck, cria o banco `ponte_servicos_test` além do banco `ponte_servicos` e configura `DATABASE_URL` e `DATABASE_URL_TEST` no ambiente do job. As credenciais são temporárias e restritas ao container efêmero do runner. O teste HTTP de integração deve executar contra o banco dedicado e não pode aparecer como ignorado.


## Dependência nativa Argon2id — TASK-009

A API utiliza `argon2@0.44.0` para gerar e verificar hashes Argon2id, com baseline aprovado de 19 MiB (19.456 KiB), 2 iterações e paralelismo 1 (ADR-0012). O lockfile foi atualizado com pnpm 12.18.0 e a instalação frozen, o build nativo e os testes foram aprovados na CI #121 da main. O workspace autoriza explicitamente somente o script nativo do pacote `argon2` por meio de `allowBuilds.argon2: true`; a política global de bloqueio de scripts permanece ativa. A medição de custo operacional e os controles de admissão/concorrência continuam pendentes.

 
As chaves HMAC devem ser geradas independentemente com pelo menos 32 bytes aleatórios (por exemplo, `openssl rand -base64 32`) e fornecidas somente ao backend por configuração segura. Não copie valores reais para `.env.example`, documentação, logs ou Git. A API carrega e valida o keyring na primeira derivação e o mantém em cache durante a vida do processo; configuração ausente/inválida falha de forma fechada quando o serviço é utilizado. Uma rotação exige atualização coordenada das variáveis e reinício de todas as instâncias, sem convivência de versões ativas divergentes. A versão ativa é a única retornada para gravação; a versão anterior aparece somente nos candidatos de consulta. A rotação deve seguir o [ADR-0018](adr/0018-versioned-auth-hmac-identifiers.md), incluindo retenção mínima de 24 horas e até a migração de todos os registros antigos.


## Autenticação web, Origins e CSRF

Configure `AUTH_ALLOWED_ORIGINS` no ambiente da API com uma lista separada por vírgulas de origens exatas (scheme + host + porta), sem caminhos ou barra final. Exemplo local: `http://localhost:3000`. Produção deve listar somente os domínios web oficiais. A lista vazia não autoriza requisições que alteram estado; a API falha fechada. Em produção, somente Origins HTTPS são aceitas. O navegador não acessa a API diretamente.

O navegador chama somente o Next.js na mesma origem, por meio de `/api/*`. O Route Handler BFF encaminha ao NestJS o `Origin` original, `Cookie`, `X-CSRF-Token` e `X-Forwarded-For` recebido do ingresso; o encaminhamento só é habilitado com `BFF_TRUSTED_INGRESS=true`, após garantir que o proxy/ingress diante do Next.js sobrescreve ou anexa o IP real do cliente e nunca confia cegamente no valor enviado pelo navegador. No NestJS, `TRUSTED_PROXY_CIDRS` deve listar somente o endereço/rede privada do BFF; a API valida o Origin permitido, o double-submit CSRF e, nas rotas autenticadas, o hash vinculado à sessão no PostgreSQL. O NestJS também exige `X-Internal-Api-Key`, validado em tempo constante contra `API_INTERNAL_SHARED_SECRET`; sem a credencial, a requisição é rejeitada. CORS não é habilitado no bootstrap da API, pois o navegador não a acessa diretamente.

Endpoints da API disponíveis sob o prefixo interno `/api/v1` (expostos ao navegador pelo prefixo same-origin `/api` do Next.js):
- `POST /auth/register`: cadastra conta CLIENT ou PROVIDER; não cria sessão automaticamente.
- `GET /auth/csrf`: emite/renova token CSRF e cookie legível pelo frontend.
- `POST /auth/login`: recebe e-mail/senha, cria sessão e cookies.
- `GET /auth/me`: valida sessão e retorna o usuário atual.
- `POST /auth/logout`: revoga a sessão atual.
- `POST /auth/sessions/close-others`: encerra outras sessões do usuário.
- `POST /admin/accounts/:userId/block`: bloqueia conta CLIENT/PROVIDER com justificativa, somente ADMIN/SUPER_ADMIN.
- `POST /admin/accounts/:userId/unblock`: desbloqueia conta ADMIN_BLOCKED com justificativa, somente ADMIN/SUPER_ADMIN.

Cookie de sessão: `ponte_session`, HttpOnly, SameSite=Lax, Path=/, sem Domain; Secure em produção/HTTPS. Cookie CSRF: `ponte_csrf`, SameSite=Lax, Path=/, sem HttpOnly, sem Domain; Secure em produção/HTTPS. O token CSRF não substitui a validação de sessão. Não registrar cookies, tokens ou cabeçalhos de autenticação em logs.


**Topologia web/API:** o navegador mantém os cookies na origem da aplicação Next.js e os envia ao BFF same-origin. O BFF encaminha os cookies servidor-servidor à API privada. Assim, o navegador não depende de cookies cross-site nem de CORS entre web e API; manter `SameSite=Lax` conforme ADR-0014.


Para desenvolvimento local, a API lê `AUTH_ALLOWED_ORIGINS` e `API_INTERNAL_SHARED_SECRET` do arquivo `.env` na raiz do repositório. O Next.js lê `API_INTERNAL_URL` e o mesmo `API_INTERNAL_SHARED_SECRET` a partir de `apps/web/.env.local`: copie `apps/web/.env.example` e configure o mesmo segredo aleatório nos dois ambientes. Em CI/produção, injete ambos como secrets/configuração exclusiva do servidor; não use variáveis `NEXT_PUBLIC_*`.


## Rotação operacional de chaves HMAC de autenticação

A rotação segue o ADR-0018 e deve ser coordenada para todas as instâncias da API. Não existe rehash offline: os valores originais de e-mail/IP não são persistidos e um digest HMAC antigo não permite derivar o digest novo.

1. Gere uma chave nova com pelo menos 32 bytes aleatórios, por exemplo `openssl rand -base64 32`, e escolha uma versão inédita.
2. Prepare a configuração idêntica em todas as instâncias: versão/chave novas como `AUTH_IDENTIFIER_HMAC_ACTIVE_*` e versão/chave atuais como `AUTH_IDENTIFIER_HMAC_PREVIOUS_*`.
3. Faça uma troca coordenada de todas as instâncias, sem coexistência de versões ativas divergentes. Reinicie os processos para recarregar o keyring.
4. Monitore erros de autenticação, falhas de migração e o volume de registros antigos. A migração é sob demanda: ocorre quando uma tentativa de autenticação fornece novamente o identificador bruto e permite calcular os dois digests.
5. Antes de remover a chave anterior, aguarde no mínimo 24 horas e confirme que a consulta abaixo não retorna linhas para a versão antiga (ou que todas as contagens sejam zero):

```sql
SELECT 'auth_attempt_states' AS source, identifier_type, COUNT(*) AS remaining
FROM auth_attempt_states
WHERE identifier_version = 'VERSAO_ANTERIOR'
GROUP BY identifier_type
UNION ALL
SELECT 'security_alerts' AS source, identifier_type, COUNT(*) AS remaining
FROM security_alerts
WHERE identifier_version = 'VERSAO_ANTERIOR'
GROUP BY identifier_type;
```

6. Se houver qualquer linha/contagem, mantenha a chave anterior. Registros de identidades inativas podem permanecer antigos até uma nova autenticação ou até a retenção autorizada removê-los; não altere digests manualmente nem apague estados/alertas para forçar a conclusão.
7. Somente quando não houver dependências, remova o par `AUTH_IDENTIFIER_HMAC_PREVIOUS_*` de todas as instâncias em uma nova troca coordenada. Não inicie outra rotação enquanto a anterior estiver configurada.

**Rollback operacional:** diante de falhas de migração, mantenha as duas chaves configuradas e reverta o código de forma coordenada. Não remova a chave anterior nem edite registros diretamente. A atomicidade de estados, eventos e alertas foi validada no teste PostgreSQL de rollback da FEAT-003 (CI #392); isso não substitui o ensaio de rotação em staging.


## 12. Stack completa em Docker Compose

A composição executa a aplicação completa, além da infraestrutura:

| Serviço | Responsabilidade | Acesso |
|---|---|---|
| web | Next.js em modo desenvolvimento (HTTP local) | http://localhost:3000 |
| api | NestJS, porta interna 3001 | Somente rede interna do Compose |
| worker | Worker BullMQ de retenção | Somente rede interna do Compose |
| migrate | Aplicação única das migrations versionadas | Executa antes de API e worker |
| postgres | PostgreSQL 17 | Porta local configurável, loopback |
| redis | Redis 7 com AOF e autenticação | Porta local configurável, loopback |

Os Dockerfiles ficam em apps/web/Dockerfile e apps/api/Dockerfile. O mesmo artefato da API é reutilizado pelo worker e pelo serviço de migrations. O build usa Node.js 26.13.1, Corepack/pnpm 12.18.0 e o lockfile do workspace. O .dockerignore impede que .env, dependências e artefatos locais sejam enviados ao contexto de build.

### Preparação e inicialização (PowerShell)

```powershell
Copy-Item .env.example .env
# Edite .env e substitua TODAS as credenciais/segredos de exemplo por valores locais próprios.
docker compose config
docker compose up --build -d
docker compose ps
docker compose logs -f web api worker
```

Acesse http://localhost:3000. O Next.js usa API_INTERNAL_URL=http://api:3001 dentro da rede Docker; não use localhost para comunicação entre containers. A API não publica uma porta no host, preservando a fronteira BFF/API aprovada. O serviço migrate aguarda PostgreSQL saudável e executa prisma migrate deploy; API e worker aguardam a conclusão bem-sucedida. Não são criadas migrations automaticamente.

### Operação

```powershell
docker compose ps
docker compose logs -f <serviço>
docker compose restart web api worker
docker compose down
```

Para acessar PostgreSQL/Redis do host, use as portas configuradas em POSTGRES_PORT e REDIS_PORT. Dentro dos containers, as conexões usam os nomes DNS postgres:5432 e redis:6379. O volume nomeado preserva os dados após docker compose down; docker compose down -v remove os dados e só deve ser executado quando essa perda for intencional.

### Segredos e segurança local

O .env.example contém exclusivamente valores ilustrativos. Antes de iniciar, substitua as senhas de PostgreSQL/Redis, API_INTERNAL_SHARED_SECRET e a chave HMAC por valores únicos gerados para o ambiente local. Nunca use os valores de exemplo em ambientes compartilhados ou produção. O segredo interno é compartilhado somente entre web e API; a chave HMAC e credenciais de banco/Redis são entregues apenas aos serviços que precisam delas. O token do gateway Staging permanece opcional e exclusivamente no backend.

### Limitações

A composição é destinada ao desenvolvimento/validação local, não é uma configuração de produção: não inclui TLS/ingress, gestão externa de segredos, backup automatizado ou escalabilidade horizontal. A disponibilidade real da stack depende da execução de docker compose build/up em ambiente Docker; uma validação estática do YAML, isoladamente, não comprova o funcionamento dos containers.
