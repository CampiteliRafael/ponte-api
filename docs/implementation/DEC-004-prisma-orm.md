# DEC-004 — Escolha do ORM e ferramenta de migrações

- **Estado:** DONE (decisão documental registrada; ferramentas não instaladas)
- **Data:** 2026-11-28
- **Tipo:** Decisão técnica
- **Dependências:** TypeScript, Next.js, NestJS e PostgreSQL aprovados

## Objetivo

Definir a ferramenta de mapeamento objeto-relacional e o fluxo de migrações para persistência PostgreSQL.

## Decisão aprovada

- ORM: Prisma ORM.
- Ferramenta de migrações: Prisma Migrate.
- Prisma Client será utilizado na infraestrutura/persistência do backend NestJS.
- Schema e migrações deverão ser versionados e revisados.
- Domínio e casos de uso não deverão ficar acoplados diretamente às APIs do Prisma.

## Justificativa

Prisma oferece schema declarativo, cliente gerado com tipagem para TypeScript e fluxo integrado de migrações. A escolha se encaixa na stack aprovada (NestJS + PostgreSQL) e fornece um caminho direto para desenvolver a persistência sem antecipar abstrações desnecessárias.

A adoção não elimina a necessidade de projetar corretamente constraints, índices, transações, concorrência e integridade dos pagamentos no PostgreSQL.

## Arquivos atualizados

- README.md
- docs/04-architecture.md
- docs/09-environment-and-operations.md
- docs/adr/README.md
- docs/implementation/README.md
- docs/implementation/DEC-003-postgresql-database.md
- docs/adr/0006-prisma-orm.md (criado)

## Validação realizada

- [x] Diretrizes atuais, README e documentos pertinentes consultados antes da alteração.
- [x] Decisão aprovada explicitamente.
- [x] Arquivos relidos após a gravação e conteúdo principal conferido no GitHub.
- [ ] Dependências instaladas e Prisma Client gerado (não realizado).
- [ ] Conexão PostgreSQL e migração inicial testadas (não realizado).

## Pendências

- Definir gerenciador de pacotes e estrutura do repositório.
- Definir versões compatíveis do Prisma e PostgreSQL durante a configuração.
- Configurar `DATABASE_URL` e serviço PostgreSQL local.
- Criar schema inicial e primeira migração.
- Criar e executar testes de integração da persistência.

## Limitações

Este registro comprova somente a aprovação e documentação da decisão. Prisma não foi instalado, PostgreSQL não foi provisionado e nenhuma migração ou teste foi executado.
