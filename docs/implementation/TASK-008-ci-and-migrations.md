# TASK-008 — CI e operação de migrações

- **Feature:** FEAT-002
- **Estado:** DONE
- **Data:** 2026-11-29
- **Requisitos relacionados:** fundação técnica de persistência; execução automatizada dos testes PostgreSQL; operação segura de migrações
- **Dependências:** TASK-005, TASK-006 e TASK-007; ADR-0005 (PostgreSQL), ADR-0006 (Prisma) e ADR-0015 (qualidade e testes)

## Objetivo e escopo

Executar o teste de integração HTTP da API contra PostgreSQL real no GitHub Actions e disponibilizar comandos explícitos para criação e aplicação controlada de migrações Prisma.

Incluído:
- Serviço PostgreSQL 17 no job de CI, com healthcheck.
- Banco principal de CI e banco de testes dedicado, sem compartilhamento de schema/database.
- Configuração de `DATABASE_URL` e `DATABASE_URL_TEST` somente no ambiente do workflow.
- Execução obrigatória do teste de integração existente, sem permitir que ele seja ignorado por ausência da variável.
- Scripts separados para `prisma migrate dev` e `prisma migrate deploy`.
- Documentação de uso, limites e segurança operacional.

Fora do escopo:
- Criar modelos, tabelas ou migrações artificiais.
- Executar migrações reais enquanto o schema não possuir modelos persistentes aprovados.
- Alterar regras de negócio, contratos HTTP ou dados do domínio.
- Provisionar banco remoto, staging ou produção.

## Decisões técnicas

- O serviço do GitHub Actions utiliza `postgres:17-alpine`, alinhado à versão local.
- O container inicializa o banco `ponte_servicos`; a CI cria adicionalmente `ponte_servicos_test`.
- `DATABASE_URL` aponta para `ponte_servicos` e `DATABASE_URL_TEST` para `ponte_servicos_test`. O teste existente valida a separação antes de inicializar a aplicação e usa a URL de teste no Prisma.
- O teste executa somente a consulta técnica `SELECT 1`; não exige tabelas nem migrations.
- `prisma:migrate:dev` destina-se ao desenvolvimento e criação/revisão de migrations. `prisma:migrate:deploy` aplica somente migrations versionadas em ambientes controlados.
- Nenhum comando de migração será executado nesta Task enquanto o schema estiver sem modelos; a primeira migration será criada com a primeira entidade persistente aprovada.
- Nenhum segredo real será necessário no workflow; as credenciais são efêmeras e exclusivas do serviço de CI.

## Critérios de conclusão

- [x] Workflow declara PostgreSQL 17 como serviço e aguarda healthcheck.
- [x] Workflow cria banco de teste separado e define as duas URLs no job.
- [x] Scripts Prisma separados para desenvolvimento e deploy foram adicionados.
- [x] Documentação explica os comandos e proíbe executar migrations artificiais.
- [x] Teste HTTP de integração executa na CI (não ignorado) e passa contra PostgreSQL real.
- [x] `pnpm install --frozen-lockfile`, formatação, lint, typecheck, testes e build passam no GitHub Actions.
- [x] Execução final da CI e arquivos alterados registrados com evidência.

## Implementação e validação concluídas:
- `.github/workflows/ci.yml`: serviço PostgreSQL, criação do banco dedicado e variáveis de conexão do job.
- `apps/api/package.json`: scripts `prisma:migrate:dev` e `prisma:migrate:deploy`.
- `docs/08-testing-and-ci.md`: configuração e comportamento esperado da integração no workflow.
- `docs/09-environment-and-operations.md`: comandos de migração e operação segura.
- `docs/implementation/README.md` e `docs/implementation/FEAT-002-persistence-foundation.md`: acompanhamento da Task e Feature.
- `README.md`: status atualizado.

## Testes da Task

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Serviço PostgreSQL saudável no runner | CI/Integração | Aprovado | CI #151 — job Quality checks concluído com sucesso; PostgreSQL 17 iniciou e aceitou conexões |
| Banco de teste distinto do banco principal | Integração | Aprovado | CI #151 — `ponte_servicos_test` criado separadamente; teste de integração utilizou `DATABASE_URL_TEST` |
| Endpoint HTTP consulta PostgreSQL via Prisma | Integração | Aprovado | CI #151 — `database-health.integration.spec.ts` executou 1 teste e passou |
| Comandos Prisma de migração disponíveis | Operação | Aprovado | Scripts `prisma:migrate:dev` e `prisma:migrate:deploy` presentes em `apps/api/package.json`; migration deploy executado com sucesso na CI #151 |
| Verificações gerais | CI | Aprovado | CI #151 — frozen install, migrations, Prisma generate, Prettier, ESLint, typecheck, 33 testes (9 arquivos) e builds Web/API passaram |

## Qualidade e documentação

- [x] Diretrizes, README, guia de implementação, CI, ambiente, TASK-007, FEAT-002 e ADRs relevantes consultados.
- [x] Documentação de CI e operação atualizada junto da configuração.
- [x] Formatação, lint, typecheck, testes e build aprovados após a alteração.
- [x] Execução real da integração PostgreSQL na CI comprovada.
- [x] Releitura dos arquivos publicados no GitHub.

## Limitações e riscos

- A integração exercita conectividade HTTP/API/Prisma e consulta `SELECT 1`; não valida migrations ou tabelas de domínio.
- A aplicação de migrations permanece N/A nesta Task porque o schema ainda não possui modelos persistentes. Criar migration vazia ou tabela artificial é explicitamente proibido pela FEAT-002.
- Concluída com a execução #151 da CI da PR #11, no SHA `c1e4d3fd928f8102a3257404fa991afe4f2734bb`. A execução aplicou migrations, gerou Prisma Client, executou a integração PostgreSQL sem skip, aprovou 33 testes e concluiu os builds.
