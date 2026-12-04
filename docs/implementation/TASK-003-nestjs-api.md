# TASK-003 — Aplicação API NestJS

- **Feature:** FEAT-001
- **Estado:** DONE
- **Data:** 2026-11-28
- **Requisitos relacionados:** preparação técnica; ADR-0004 (NestJS); ADR-0007 (pnpm workspaces); ADR-0011 (BFF/Proxy)
- **Dependências:** workspace raiz; Node.js 26.13.1; pnpm 12.18.0; TASK-001 parcialmente pendente do lockfile

## Objetivo e escopo

Criar a aplicação NestJS mínima em `apps/api`, integrada ao monorepo, com TypeScript estrito, scripts reais de desenvolvimento/build/typecheck e um endpoint técnico para comprovar que o servidor inicia e responde.

Incluído:
- Manifesto privado `@ponte-servicos/api` com dependências NestJS.
- NestJS 12.6.3, CLI 12.0.15 e Schematics 12.0.17, versões estáveis atuais consultadas em 2026-11-28.
- TypeScript 6.0.3 e módulos ESM/NodeNext, compatíveis com o Node.js 26.13.1 aprovado.
- Módulo raiz e controller de status mínimos.
- Prefixo global REST `/api/v1`, conforme a arquitetura aprovada.
- Porta local padrão 3001, sobrescrita por `PORT`.
- Scripts `build`, `start`, `start:dev`, `start:prod` e `typecheck`.

Fora do escopo:
- Módulos e regras de negócio.
- Banco de dados, Prisma, Redis, BullMQ e Docker Compose.
- Autenticação, autorização, sessões, CSRF, rate limiting e credencial interna BFF/API.
- Implementação do BFF no Next.js.
- Swagger/OpenAPI executável, validação DTO global e configuração operacional de rede.
- Ferramentas centralizadas de lint/format/testes e CI (TASK-004).

## Critérios de conclusão

- [x] Aplicação localizada em `apps/api` e reconhecida pelo padrão `apps/*` do workspace.
- [x] Manifesto e scripts da aplicação declarados.
- [x] NestJS, CLI e Schematics em versões estáveis compatíveis com Node.js 26.
- [x] TypeScript estrito e configuração ESM/NodeNext declarados.
- [x] Prefixo global `/api/v1` configurado.
- [x] Endpoint técnico de status implementado, sem comportamento de domínio.
- [x] Instalação das dependências validada localmente com pnpm 12.18.0.
- [x] Typecheck executado sem erros.
- [x] Build de produção executado sem erros.
- [x] Servidor iniciado localmente e endpoint `GET /api/v1` validado por HTTP.
- [x] Documentação e evidências locais revisadas após execução.

## Implementação

Arquivos criados:
- `apps/api/package.json`
- `apps/api/nest-cli.json`
- `apps/api/tsconfig.json`
- `apps/api/tsconfig.build.json`
- `apps/api/src/main.ts`
- `apps/api/src/app.module.ts`
- `apps/api/src/app.controller.ts`

O endpoint retorna somente o identificador técnico do serviço e o estado `ok`. Ele não representa health check de dependências externas, nem comprova disponibilidade de banco, Redis ou integrações.

## Testes da Task

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Instalação de dependências | Instalação | Aprovado | Execução local de `pnpm install` com pnpm 12.18.0 confirmada durante a TASK-002; instalação da API integrada ao workspace |
| Typecheck | Estático | Aprovado | `pnpm --filter @ponte-servicos/api typecheck` finalizado sem erros no PowerShell local (2026-11-28) |
| Build NestJS | Build | Aprovado | `pnpm --filter @ponte-servicos/api build` finalizado sem erros no PowerShell local (2026-11-28) |
| Inicialização e `GET /api/v1` | Smoke test HTTP | Aprovado | `Invoke-RestMethod http://localhost:3001/api/v1` retornou `service=ponte-servicos-api` e `status=ok` no PowerShell local (2026-11-28) |
| Testes unitários/integração | N/A nesta etapa | N/A | Não há regras de domínio, persistência ou integração; harness será configurado na TASK-004 |

## Qualidade e documentação

- [x] Prettier format:check (validado posteriormente de forma centralizada na TASK-004).
- [x] Lint (validado posteriormente de forma centralizada na TASK-004).
- [x] Typecheck.
- [x] Build.
- [x] Guia de ambiente e README revisados para refletir os comandos e o estado real.
- [x] Limitações e pendências registradas.

## Limitações e riscos

- A instalação determinística do workspace foi concluída posteriormente na TASK-001, com lockfile versionado e `pnpm install --frozen-lockfile` aprovado.
- O endpoint de status é somente um recurso técnico temporário; não deve ser confundido com readiness/liveness completo.
- A API ainda não implementa autenticação, autorização, validação de entrada, rate limiting, proteção da credencial interna ou regras de negócio. Não deve ser exposta publicamente.
- A API foi executada localmente; typecheck, build e smoke test HTTP foram confirmados pelo responsável do projeto em 2026-11-28.

## Evidências

- Validação local informada pelo responsável em 2026-11-28: `pnpm install` previamente executado com pnpm 12.18.0; `pnpm --filter @ponte-servicos/api typecheck` e `pnpm --filter @ponte-servicos/api build` finalizaram sem erros; `Invoke-RestMethod http://localhost:3001/api/v1` retornou `service=ponte-servicos-api` e `status=ok`.
- Fontes oficiais consultadas para compatibilidade e versões: [NestJS version compatibility](https://docs.nestjs.com/faq/versions), [NestJS migration guide](https://docs.nestjs.com/migration-guide), [NestJS releases](https://github.com/nestjs/nest/releases), [Nest CLI no npm](https://www.npmjs.com/package/@nestjs/cli) e [Nest Schematics no npm](https://www.npmjs.com/package/@nestjs/schematics).
- Implementação registrada na branch `main`; verificações locais executadas no ambiente Windows do responsável. Prettier, lint e suíte de testes automatizados centralizados foram concluídos posteriormente na TASK-004.
