# TASK-007 — Integração da API e testes PostgreSQL

- **Feature:** FEAT-002
- **Estado:** DONE
- **Data:** 2026-11-28
- **Requisitos relacionados:** fundação técnica de persistência; conectividade PostgreSQL; verificação operacional da API
- **Dependências:** TASK-005 e TASK-006 concluídas; ADR-0005 e ADR-0006 aceitas

## Objetivo e escopo

Comprovar que a API NestJS consegue executar uma consulta real ao PostgreSQL por meio do Prisma e disponibilizar uma verificação técnica de conectividade que não exponha detalhes internos do banco.

Incluído:
- Endpoint técnico `GET /api/v1/health/database`, separado do endpoint geral de status.
- Consulta estática e somente de leitura (`SELECT 1`) pelo Prisma Client.
- Resposta segura de sucesso e falha, sem expor mensagens do driver, SQL, URL ou credenciais.
- Testes unitários do controller para sucesso e indisponibilidade.
- Teste de integração HTTP real com NestJS, Prisma e PostgreSQL.
- Banco de testes dedicado configurado por `DATABASE_URL_TEST`; a suíte de integração não deve apontar para o mesmo banco definido em `DATABASE_URL`.
- Documentação de configuração e execução dos testes.

Fora do escopo:
- Entidades, modelos de domínio, tabelas ou migrações artificiais.
- Alterações em regras de negócio, autenticação ou autorização.
- Configuração do serviço PostgreSQL no GitHub Actions e pipeline de CI, previstos na TASK-008.
- Endpoints de negócio ou consultas que leiam/escrevam dados da aplicação.

## Decisões técnicas de implementação

- Manter o endpoint geral existente sem alteração.
- Isolar a verificação em um controller técnico próprio.
- Executar somente `SELECT 1`; nenhum dado de negócio será lido ou alterado.
- Usar `DATABASE_URL_TEST` para o teste real, exigindo banco de testes distinto do banco de desenvolvimento.
- Quando `DATABASE_URL_TEST` não estiver configurada, o teste de integração será explicitamente ignorado; a execução real deverá ser realizada localmente e posteriormente habilitada na CI pela TASK-008.
- Não registrar ou retornar detalhes de exceções do PostgreSQL/Prisma.

## Critérios de conclusão

- [x] Endpoint técnico executa consulta real via Prisma e retorna sucesso somente após a consulta.
- [x] Falhas de consulta retornam erro HTTP 503 com mensagem segura, sem detalhes internos.
- [x] Endpoint geral de status permanece compatível; `AppController` possui teste de regressão para o payload técnico.
- [x] Testes unitários cobrem sucesso e indisponibilidade.
- [x] Teste de integração sobe a aplicação NestJS e consulta PostgreSQL real usando banco isolado.
- [x] Teste de integração impede o uso acidental do mesmo banco de desenvolvimento.
- [x] Nenhum modelo, tabela ou migração artificial foi criado.
- [x] Configuração e execução dos testes estão documentadas.
- [x] Formatação, lint, typecheck, testes e build pertinentes foram executados e aprovados — `pnpm check`, exit code 0 em 2026-11-28.

## Implementação

A análise inicial confirmou que `PrismaService` já está registrado no `AppModule` e conecta no lifecycle NestJS. Os testes existentes de lifecycle usam spies e não comprovam conectividade real.

Implementação adicionada à `main`:
- `apps/api/src/health/database-health.controller.ts`: endpoint HTTP com consulta `SELECT 1` e resposta genérica HTTP 503 em caso de falha.
- `apps/api/src/health/database-health.controller.spec.ts`: testes unitários de sucesso e falha segura.
- `apps/api/src/health/database-health.integration.spec.ts`: sobe a aplicação NestJS e testa o endpoint por HTTP contra `DATABASE_URL_TEST`, validando separação em relação a `DATABASE_URL`.
- `apps/api/src/app.module.ts`: registra o controller técnico.

A execução local dos testes de health foi reportada pelo responsável: o teste HTTP de integração passou (1 teste) e a suíte `apps/api/src/health` passou com 2 arquivos e 3 testes. A CI #151 executou a integração contra PostgreSQL 17 real e dedicado; `database-health.integration.spec.ts` passou com 1 teste. A regressão do endpoint geral também foi executada por `apps/api/src/app.controller.spec.ts`.

## Testes da Task

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Endpoint responde após consulta bem-sucedida | Unitário | Aprovado | `pnpm exec vitest run apps/api/src/health` — 3 testes aprovados no total |
| Falha de conexão é convertida em HTTP 503 sem detalhes internos | Unitário | Aprovado | `pnpm exec vitest run apps/api/src/health` — 3 testes aprovados no total |
| API HTTP + Prisma + PostgreSQL real | Integração | Aprovado | `pnpm exec vitest run apps/api/src/health/database-health.integration.spec.ts` — 1 teste aprovado |
| Isolamento do banco de testes | Configuração/Integração | Aprovado | Verificação de diferença entre `DATABASE_URL` e `DATABASE_URL_TEST` executada no setup do teste |
| Endpoint geral preservado | Regressão | Aprovado | `apps/api/src/app.controller.spec.ts` — teste executado na CI #151 |

## Qualidade e documentação

- [x] Formatação e lint locais registrados nesta Task — `pnpm check`, 2026-11-28.
- [x] Typecheck e build da API locais registrados nesta Task — `pnpm check`, 2026-11-28.
- [x] Testes unitários e de integração da suíte health executados.
- [x] Suíte completa executada após remover o teste temporário de diagnóstico: `pnpm check` — exit code 0; 4 arquivos e 6 testes aprovados; Prettier, ESLint, typecheck Web/API e builds Web/API aprovados (2026-11-28).
- [x] Estratégia de testes/CI e troubleshooting SWC documentados em `docs/08-testing-and-ci.md`; decisão registrada em `docs/adr/0015-quality-tooling.md`.
- [x] Limitações e dependência da TASK-008 registradas.

## Registro da falha de CI e correção aplicada (2026-11-28)

A execução [#46211826767, job 141187063804](https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46211826767/job/141187063804) falhou durante o typecheck da API porque o Prisma Client não existia no runner limpo. O ambiente local não reproduzia a falha porque já possuía o artefato gerado.

Correção técnica aplicada diretamente à `main`:
- O workflow agora executa `pnpm --filter @ponte-servicos/api prisma:generate` depois da instalação frozen e antes do typecheck.
- A etapa fornece uma `DATABASE_URL` PostgreSQL fictícia somente para carregar a configuração Prisma. A geração do cliente não estabelece conexão com o banco.
- Nenhum schema, modelo, tabela, migration ou regra de negócio foi alterado.

A alteração está registrada no commit do workflow `f483eeb96c36381d32f117a17a97ac34e9127fc2` e na documentação de CI `f61eec151882d33076456a66ca07db21a29f1798`. A validação definitiva depende da nova execução do GitHub Actions; não marcar a pipeline como corrigida até observar o job concluído com sucesso. A integração PostgreSQL real na CI permanece no escopo da TASK-008.

## Limitações e riscos

- A integração real depende de PostgreSQL local e de um banco dedicado de testes. Não executar testes contra o banco de desenvolvimento ou produção.
- A CI #151 subiu PostgreSQL 17, aplicou migrations e executou o teste de integração HTTP real; resultado registrado em https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46302254611.
- A execução local completa de `pnpm check` foi reportada como aprovada em 2026-11-28 (exit code 0). A CI #151 aprovou 33 testes em 9 arquivos, incluindo a integração PostgreSQL e o teste do endpoint geral. Os critérios desta Task estão atendidos.
