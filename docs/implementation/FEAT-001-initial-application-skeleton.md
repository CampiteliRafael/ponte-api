# FEAT-001 — Esqueleto inicial da aplicação

- **Estado:** DONE
- **Data:** 2026-11-28
- **Requisitos/regras:** preparação técnica; sem alteração de regras funcionais do produto
- **Tasks:** TASK-001 (workspace), TASK-002 (Next.js), TASK-003 (NestJS), TASK-004 (qualidade e CI)
- **Dependências:** decisões aprovadas de TypeScript, Next.js, NestJS, pnpm workspaces e versões-base da stack

## Objetivo e escopo

Criar a fundação técnica do monorepo e as aplicações web e API, com configurações e verificações de qualidade executáveis.

Incluído:
- Workspace pnpm e configuração raiz.
- Aplicação web Next.js em `apps/web`.
- API NestJS em `apps/api`.
- Ferramentas e scripts reais de qualidade.
- Validação automatizada em GitHub Actions após existirem manifests, lockfile e scripts.

Fora do escopo desta Feature:
- Banco de dados, Prisma, Redis, BullMQ e Docker Compose.
- Módulos de domínio e regras de negócio.
- Integrações externas e funcionalidades do MVP.

## Critérios de aceite

- [x] Workspace pnpm instalado de forma determinística a partir de lockfile versionado; `pnpm install --frozen-lockfile` passou em 2026-11-28.
- [x] Node.js e pnpm alinhados às versões aprovadas (Node.js 26.13.1 em `.node-version`/CI; pnpm 12.18.0 em `packageManager`/CI).
- [x] Aplicação Next.js inicializável e compilável (typecheck, build e smoke test local registrados na TASK-002).
- [x] API NestJS inicializável e compilável (typecheck, build e smoke test local registrados na TASK-003).
- [x] Scripts reais de formatação, lint, typecheck e testes declarados na raiz e validados localmente (TASK-004).
- [x] Workflow GitHub Actions executando as verificações configuradas (execução bem-sucedida no push da `main`; gatilho de Pull Request configurado).
- [x] README e guias de ambiente/testes atualizados com os comandos e resultados verificados.

## Cenários de validação integrada

| Cenário | Requisito | Tipo | Resultado | Evidência |
|---|---|---|---|---|
| Lockfile versionado | Preparação técnica | Revisão | Aprovado | `pnpm-lock.yaml` versionado na `main`, commit `796dec7` |
| Instalação determinística do workspace | Preparação técnica | Integração | Aprovado | `pnpm install --frozen-lockfile` passou em 2026-11-28 com pnpm 12.18.0 e reconheceu os 3 projetos |
| Build das aplicações web e API | Preparação técnica | Integração | Aprovado | `pnpm build` executou os builds Next.js e NestJS em sequência, sem erros, em 2026-11-28 |
| Verificações automatizadas | Qualidade | CI | Aprovado | Run #15 do GitHub Actions concluído com sucesso no commit `0d1cc7f`; todos os passos do job passaram; workflow também possui gatilho para Pull Requests |

## Verificações da Feature

- [x] Todas as Tasks vinculadas estão DONE.
- [x] Critérios de aceite validados no conjunto integrado.
- [x] Testes de integração/E2E/regressão aplicáveis executados ou registrados como N/A com justificativa.
- [x] Documentação revisada e atualizada.
- [x] Limitações e itens pendentes registrados.

## Evidências e pendências

- A configuração inicial do workspace foi incorporada à `main` pela PR #4.
- TASK-001 está DONE: lockfile versionado no commit `796dec7` e instalação `pnpm install --frozen-lockfile` aprovada em 2026-11-28.
- TASK-002 está DONE: instalação local confirmada com pnpm 12.18.0, typecheck e build aprovados, e smoke test local com `GET / 200`. Lint/Prettier ficam para TASK-004.
- TASK-003 está DONE: estrutura NestJS 12.6.3 criada em `apps/api`; instalação local com pnpm 12.18.0, typecheck, build e smoke test HTTP foram confirmados pelo responsável em 2026-11-28.
- As verificações locais de qualidade e os builds web/API foram executados em 2026-11-28, conforme TASK-004. A validação integrada foi concluída para o escopo técnico desta Feature. Testes E2E e integração web→API são N/A: a Feature entrega apenas os esqueletos técnicos; BFF/Proxy, banco, módulos de domínio e jornadas funcionais estão explicitamente fora do escopo. Os smoke tests HTTP individuais da web (`GET /` → 200) e API (`GET /api/v1` → `status: ok`) foram validados nas respectivas Tasks. A CI foi aprovada no push da `main` (run #15); o gatilho de Pull Request está configurado e será exercitado quando houver um PR futuro.
