# TASK-005 — PostgreSQL local com Docker Compose

- **Feature:** FEAT-002
- **Estado:** DONE
- **Data:** 2026-11-28
- **Requisitos relacionados:** infraestrutura técnica de persistência
- **Dependências:** FEAT-001 concluída; ADR-0005 aceita

## Objetivo e escopo

Disponibilizar PostgreSQL para desenvolvimento local por Docker Compose, com versão controlada, volume nomeado, healthcheck e exposição da porta somente no loopback.

Não inclui Redis, dados de domínio, migrações ou banco remoto.

## Critérios de conclusão

- [x] `docker compose config` valida a composição.
- [x] `docker compose up -d postgres` inicia o serviço.
- [x] O healthcheck do PostgreSQL fica saudável.
- [x] `docker compose down` mantém os dados no volume nomeado.
- [x] `docker compose down -v` remove os dados somente quando solicitado (comportamento documentado; comando destrutivo não executado).
- [x] `.env.example` documenta as variáveis necessárias sem segredos reais.
- [x] README e guia de operação descrevem os comandos e o comportamento do serviço.

## Implementação

Arquivos criados na `main`:
- `compose.yaml`
- `.env.example`
- `docs/09-environment-and-operations.md`
- `README.md`

A porta publicada deverá usar o endereço `127.0.0.1`, evitando exposição do banco na rede local. A senha de exemplo é exclusivamente para desenvolvimento local e deve ser substituída no arquivo `.env` ignorado pelo Git.

## Testes da Task

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Validação do Compose | Integração | Aprovado | `docker compose config` validou a composição; execução local utilizou `POSTGRES_PORT=5433` e publicou somente em `127.0.0.1` |
| Inicialização e healthcheck | Integração | Aprovado | `docker compose up -d postgres` iniciou o serviço na porta `127.0.0.1:5433`; `docker compose ps` mostrou `Up 5 seconds (healthy)` |
| Persistência após reinício | Integração | Aprovado | Registro temporário consultado após `docker compose restart postgres`; resultado preservado (1 linha) |
| Persistência após recriação | Integração | Aprovado | Após `docker compose down` e `docker compose up -d postgres`, `SELECT * FROM volume_persistence_check` retornou `persisted-after-down` (1 linha) |

## Qualidade e documentação

- [x] Formatação e lint verificados; `pnpm check` também executado com sucesso.
- [x] Documentação de ambiente atualizada.
- [x] Pendências e limitações registradas.

## Evidências

Em 2026-11-28, após ajustar o `.env` local para utilizar a porta `5433`, o responsável executou `docker compose config`, `docker compose up -d postgres` e `docker compose ps`. O container `testevagajunior-postgres-1`, da imagem `postgres:17-alpine`, ficou `Up` e `healthy`, publicado em `127.0.0.1:5433->5432/tcp`. A persistência foi validada em duas etapas: primeiro, um registro temporário sobreviveu a `docker compose restart postgres`; depois, outro registro (`persisted-after-down`) permaneceu disponível após `docker compose down` seguido de `docker compose up -d postgres`, comprovando a reutilização do volume nomeado `postgres_data`. A tabela temporária `volume_persistence_check` foi removida com sucesso (`DROP TABLE`). O comando destrutivo `docker compose down -v` não foi executado; sua finalidade e o efeito de remover o volume estão documentados, evitando apagar dados apenas para testar essa opção. A senha local não foi compartilhada nem registrada. As verificações locais foram concluídas em 2026-11-28: `pnpm lint` terminou sem erros e `pnpm check` executou com sucesso `format:check`, lint, typecheck da Web e API, Vitest (1 teste aprovado) e builds de produção do Next.js e NestJS. O critério `docker compose down -v` foi tratado documentalmente como operação destrutiva e não foi executado; nenhum volume foi removido.
