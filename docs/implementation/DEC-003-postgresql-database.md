# DEC-003 — Escolha do banco de dados

- **Estado:** DONE (decisão documental registrada; persistência não implementada)
- **Data:** 2026-11-28
- **Tipo:** Decisão técnica
- **Dependências:** TypeScript, Next.js e NestJS aprovados

## Objetivo

Registrar a escolha do banco de dados para persistência da plataforma.

## Decisão aprovada

- Banco de dados relacional: PostgreSQL.
- A aplicação será responsável por persistir seus dados de negócio e histórico de pagamentos.
- Prisma ORM e Prisma Migrate foram aprovados em decisão separada (ADR-0006 / DEC-004) como ORM e ferramenta de migrações.

## Justificativa

O produto possui relacionamentos e invariantes transacionais entre usuários, solicitações, propostas, contratos e etapas de pagamento. PostgreSQL oferece recursos relacionais, transações e constraints adequados a esses requisitos.

## Arquivos atualizados

- README.md
- docs/04-architecture.md
- docs/07-data-model.md
- docs/09-environment-and-operations.md
- docs/adr/README.md
- docs/adr/0005-postgresql-database.md (criado)

## Validação realizada

- [x] Diretrizes de desenvolvimento consultadas na versão atual do GitHub.
- [x] README, arquitetura, modelo de dados, ambiente/operação, guia de implementação, índice de ADRs e registro de implementação consultados.
- [x] Decisão aprovada explicitamente pelo responsável pelo projeto.
- [x] Releitura dos arquivos após gravação no GitHub.
- [ ] Banco instalado, configurado ou testado (não realizado nesta etapa documental).

## Pendências

- Configurar PostgreSQL e Prisma no esqueleto da aplicação.
- Definir tipos físicos, constraints, índices e política de migrações.
- Definir variáveis de conexão, credenciais locais e serviços Docker.
- Definir estratégia de testes de integração com PostgreSQL.

## Limitações

Este registro comprova somente a escolha do PostgreSQL e sua documentação. Nenhum banco foi provisionado, nenhuma conexão foi realizada e nenhuma migração ou teste de persistência foi executado.
