# FEAT-002 — Fundação da persistência

- **Estado:** DONE
- **Data:** 2026-11-28
- **Requisitos/regras:** infraestrutura técnica de persistência; sem criação ou alteração de regras funcionais de negócio
- **Tasks:** TASK-005 (PostgreSQL local), TASK-006 (Prisma), TASK-007 (integração API e testes), TASK-008 (CI e operação)
- **Dependências:** FEAT-001 concluída; decisões ADR-0005 (PostgreSQL) e ADR-0006 (Prisma) aceitas

## Objetivo e escopo

Disponibilizar uma base de persistência PostgreSQL local e integrar o Prisma à API NestJS, com configuração segura, validação de conectividade, testes reais contra PostgreSQL e execução automatizada.

Incluído:
- Serviço PostgreSQL local via Docker Compose, com volume persistente, healthcheck e porta vinculada ao loopback.
- Variáveis locais documentadas e arquivo de exemplo sem credenciais reais.
- Prisma ORM e Prisma Migrate na API NestJS, com cliente gerado e ciclo de conexão/desconexão.
- Verificação técnica de conectividade com o banco, sem expor informações de conexão.
- Testes de integração que utilizem PostgreSQL real e dados isolados.
- CI preparada para executar os testes de integração com um serviço PostgreSQL.
- Documentação de setup, migrações, troubleshooting e validação.

Fora do escopo:
- Entidades e regras funcionais de usuários, perfis, solicitações, propostas, contratos, pagamentos, notificações ou auditoria.
- Redis/BullMQ, workers e sessões persistidas; serão implementados nos fluxos próprios.
- Dados reais, credenciais de produção, deploy ou provisionamento de banco remoto.

## Decisão de modelagem nesta Feature

Não será criada uma tabela técnica artificial nem uma migração SQL vazia apenas para demonstrar o Prisma Migrate. O schema permanecerá sem modelos de negócio nesta Feature. A primeira migração será criada junto da primeira entidade persistente aprovada, com constraints e testes correspondentes. Isso evita introduzir estruturas sem responsabilidade de domínio e mantém o histórico de migrações significativo.

A versão do Prisma será fixada em uma versão estável suportada, evitando release candidates. A versão exata e o adapter PostgreSQL serão registrados na Task/ADR antes da instalação.

## Critérios de aceite

- [x] PostgreSQL inicia localmente por Docker Compose e passa no healthcheck.
- [x] Porta do banco fica acessível somente no loopback por padrão.
- [x] Volume mantém os dados após reiniciar o container.
- [x] Variáveis locais estão documentadas e não há segredos versionados.
- [x] Prisma Client é gerado e integrado ao ciclo de vida da API.
- [x] API consegue executar uma consulta técnica real ao PostgreSQL sem expor detalhes internos.
- [x] Testes de integração executam contra PostgreSQL real e isolado.
- [x] CI executa os testes de integração com PostgreSQL e instalação frozen.
- [x] Migrações futuras têm comandos separados para desenvolvimento e aplicação controlada.
- [x] README, arquitetura, modelo de dados, testes e guia de operação refletem o estado implementado.

## Cenários de validação integrada

| Cenário | Requisito | Tipo | Resultado | Evidência |
|---|---|---|---|---|
| Subida do PostgreSQL local | Infraestrutura | Integração | Aprovado | `docker compose ps` mostrou o container `postgres:17-alpine` como `Up` e `healthy`, publicado em `127.0.0.1:5433->5432/tcp` |
| Persistência após reinício e recriação | Infraestrutura | Integração | Aprovado | Registro temporário preservado após `docker compose restart postgres` e após `docker compose down` + `docker compose up -d postgres`; consulta retornou `persisted-after-down` (1 linha). Tabela temporária removida ao final. |
| Conexão Prisma → PostgreSQL | Persistência | Integração | Aprovado | CI #151 — teste HTTP executado contra PostgreSQL 17 dedicado |
| Consulta técnica pela API | Persistência | Integração | Aprovado | CI #151 — `database-health.integration.spec.ts`, 1 teste aprovado |
| Testes de integração no CI | Qualidade | CI | Aprovado | CI #151 — migrations, teste HTTP PostgreSQL, 33 testes, typecheck e builds aprovados |

## Verificações da Feature

- [x] Todas as Tasks vinculadas estão DONE.
- [x] Critérios de aceite validados no conjunto integrado.
- [x] Testes de integração/regressão aplicáveis executados.
- [x] Documentação revisada e atualizada.
- [x] Limitações e itens N/A registrados.

## Evidências e pendências

- FEAT-001 concluída e CI inicial aprovada no run #15, conforme README.
- TASK-005: `docker compose config` validado; PostgreSQL `17-alpine` iniciou saudável em `127.0.0.1:5433`. A persistência do volume foi comprovada após reinício do serviço e após remoção/recriação do container com `docker compose down` e `docker compose up -d postgres`. A consulta retornou o marcador `persisted-after-down`; a tabela temporária foi removida (`DROP TABLE`).
- PostgreSQL 17 e Prisma 7.10.1 estão fixados e registrados nas Tasks correspondentes.
- TASK-007: endpoint `GET /api/v1/health/database` validado por integração HTTP com PostgreSQL real; teste de regressão do endpoint geral coberto por `apps/api/src/app.controller.spec.ts`.
- A validação local de Docker/volume foi informada pelo responsável em 2026-11-28. A CI #151 executou no Linux com PostgreSQL 17, migrations, integração real, 33 testes, lint, typecheck, formatação e builds.


- TASK-008: PostgreSQL 17, banco dedicado, migrations versionadas e scripts de operação foram validados na CI #151. A execução aplicou as migrations existentes antes dos testes. A Feature não cria tabelas artificiais; migrations reais pertencem às entidades aprovadas.

## Evidência final e estado da Feature

- PR #11 integrada à `main` pelo merge commit `80c656a5d1de285a2ff6268da96cb5f0c0b28ea3`.
- CI #151 aprovada no SHA da PR `c1e4d3fd928f8102a3257404fa991afe4f2734bb`: instalação frozen, PostgreSQL 17, aplicação de migrations, Prisma Client, Prettier, ESLint, typecheck, 33 testes em 9 arquivos e builds Web/API.
- A validação Docker local e persistência do volume foi informada pelo responsável e registrada acima; não foi executada pelo assistente.
- Tasks 005, 006, 007 e 008 concluídas. A Feature permanece `IN_REVIEW` até revisão desta PR e validação local do responsável.
