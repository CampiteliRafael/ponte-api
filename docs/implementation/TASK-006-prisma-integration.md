# TASK-006 — Integração do Prisma

- **Feature:** FEAT-002
- **Estado:** DONE
- **Data:** 2026-11-28
- **Requisitos relacionados:** infraestrutura de persistência PostgreSQL; acesso tipado ao banco
- **Dependências:** TASK-005 concluída; ADR-0005 e ADR-0006 aceitas

## Objetivo e escopo

Instalar e configurar o Prisma ORM na API NestJS, gerar o Prisma Client e integrar sua instância ao ciclo de vida da aplicação, mantendo o acesso ao ORM restrito à camada de infraestrutura.

Incluído:
- Fixar uma versão estável compatível do Prisma CLI, Prisma Client e adapter PostgreSQL.
- Configurar o schema Prisma inicial sem modelos de domínio e sem migração artificial.
- Configurar Prisma Migrate para futuras migrações versionadas.
- Configurar a leitura de `DATABASE_URL` do arquivo `.env` na raiz do monorepo sem expor credenciais.
- Criar um serviço NestJS singleton para inicialização e encerramento do Prisma Client.
- Documentar comandos de geração e validação.

Fora do escopo:
- Modelos e regras de negócio.
- Criação de tabelas ou migrações vazias.
- Endpoint de consulta técnica da API e testes reais de integração, previstos na TASK-007.
- Pipeline CI com PostgreSQL e comandos operacionais de migração, previstos na TASK-008.

## Decisão técnica da Task

- Prisma ORM: **7.10.1** (versão estável).
- Pacotes `prisma`, `@prisma/client` e `@prisma/adapter-pg` deverão usar a mesma versão exata.
- Utilizar `pg` como driver PostgreSQL e `@prisma/adapter-pg` como adapter obrigatório no Prisma 7.
- Utilizar o generator `prisma-client` com saída TypeScript controlada dentro de `apps/api/src`.
- Utilizar `prisma7.config.ts`, nome adotado pelo Prisma 7.10+ para evitar conflito com a configuração do Prisma 8.
- O schema inicial terá somente o provider PostgreSQL e o generator; não terá modelos nem migrações até a primeira entidade persistente aprovada.

Prisma 8 foi avaliado, mas permanece em release candidate na data desta decisão. A adoção de uma versão candidata contrariaria a diretriz de utilizar versão estável registrada no ADR-0006.

## Critérios de conclusão

- [x] Dependências Prisma e driver PostgreSQL instaladas com versões fixadas e lockfile atualizado.
- [x] Schema Prisma inicial validado pelo CLI.
- [x] Prisma Client gerado com sucesso.
- [x] Serviço Prisma integrado ao ciclo de vida NestJS, com uma instância compartilhada.
- [x] Configuração carrega `DATABASE_URL` da raiz sem registrar ou expor a URL.
- [x] Schema sem modelos; nenhuma tabela ou migração artificial foi criada.
- [x] Scripts de geração e validação documentados.
- [x] Formatação, lint, typecheck e build pertinentes aprovados.
- [x] Documentação de arquitetura, ambiente e implementação revisada para refletir o estado.

## Implementação

- Dependências `prisma`, `@prisma/client` e `@prisma/adapter-pg` fixadas em 7.10.1; `pg` em 8.23.1 e `dotenv` em 18.0.10.
- CLI Prisma 7.10.1 confirmada localmente em 2026-11-28, incluindo os engines Windows.
- Schema inicial criado em `apps/api/prisma/schema.prisma`, sem modelos.
- Configuração `apps/api/prisma7.config.ts` carrega `DATABASE_URL` do `.env` raiz sem registrar seu conteúdo.
- `PrismaService` integra conexão/desconexão ao lifecycle NestJS; o bootstrap carrega as variáveis e habilita shutdown hooks.
- O cliente gerado deve permanecer em `apps/api/src/generated/prisma`, ignorado pelo Git e por verificações de formatação/lint. Não editar código gerado manualmente.
- A validação do schema e a geração do Prisma Client foram executadas com sucesso em 2026-11-28. O código gerado permanece ignorado pelo Git.

## Testes da Task

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Instalação e versão da CLI Prisma | Ferramenta/Configuração | Aprovado | `pnpm --filter @ponte-servicos/api exec prisma --version` retornou Prisma e Client 7.10.1 e engines disponíveis em Windows x64 |
| Dependências diretas da API | Ferramenta/Configuração | Aprovado | `pnpm --filter @ponte-servicos/api list prisma @prisma/client @prisma/adapter-pg pg dotenv --depth 0` confirmou as cinco dependências e versões |
| Validação do schema Prisma | Ferramenta/Configuração | Aprovado | `pnpm --filter @ponte-servicos/api prisma:validate` confirmou schema válido em 2026-11-28 |
| Geração do Prisma Client | Build/Configuração | Aprovado | `pnpm --filter @ponte-servicos/api prisma:generate` gerou o Client 7.10.1 em 2026-11-28 |
| Inicialização e encerramento do serviço Prisma | Unitário | Aprovado | `prisma.service.spec.ts`: 2 testes aprovados pelo Vitest |
| Typecheck e build da API | Qualidade | Aprovado | Typecheck aprovado no `pnpm check`; build NestJS terminou com exit code 0 |

## Qualidade e documentação

- [x] Prettier e ESLint.
- [x] Typecheck e build da API.
- [x] Testes aplicáveis executados.
- [x] README, arquitetura e guia de ambiente revisados.
- [x] Limitações e pendências registradas.

## Limitações e riscos

- A conexão real e a consulta técnica serão verificadas na TASK-007; a geração do cliente, isoladamente, não comprova conectividade.
- A primeira migração será criada junto da primeira entidade de domínio aprovada, conforme FEAT-002.
- Não executar comandos de reset ou operações destrutivas no banco local.
- A versão estável 7.10.1 é escolhida em vez do Prisma 8 release candidate; reavaliar somente mediante decisão explícita e compatibilidade comprovada.

## Evidências

- [ADR-0005 — PostgreSQL](../adr/0005-postgresql-database.md)
- [ADR-0006 — Prisma ORM](../adr/0006-prisma-orm.md)
- [Documentação oficial de status de releases](https://www.prisma.io/docs/orm/release-status)
- [Documentação oficial de setup Prisma 7](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/introduction)
