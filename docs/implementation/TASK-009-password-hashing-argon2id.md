# TASK-009 — Serviço de hash de senhas Argon2id

- **Feature:** FEAT-003 — Autenticação, sessão e proteção contra abuso
- **Estado:** DONE
- **Data:** 2026-11-29
- **Requisitos relacionados:** hash de senha exclusivamente no backend; ADR-0012
- **Dependências:** pacote `argon2@0.44.0`; Node.js 26.13.1; pnpm 12.18.0

## Objetivo e escopo

Criar um serviço reutilizável na API NestJS para gerar e verificar hashes de senha com Argon2id, utilizando os parâmetros baseline aprovados no ADR-0012. O hash persistido deverá manter o formato PHC produzido pela biblioteca, incluindo algoritmo, versão, parâmetros e salt necessários à verificação.

Fora do escopo: cadastro/login, usuários, sessões, banco/migrations, bloqueio progressivo, atraso de resposta, rate limiting, controles de admissão/concorrência e endpoints HTTP.

## Critérios de conclusão

- [x] Dependência `argon2@0.44.0` instalada e registrada no lockfile com instalação frozen validada.
- [x] Serviço NestJS gera hashes Argon2id com memória 19 MiB (19.456 KiB), 2 iterações e paralelismo 1.
- [x] Cada hash usa salt aleatório gerado pela biblioteca; senhas não são armazenadas em texto puro.
- [x] Verificação retorna sucesso somente para a senha correspondente.
- [x] Serviço identifica hashes que necessitam de recálculo por parâmetros antigos ou variante diferente de Argon2id.
- [x] Entradas vazias são rejeitadas e erros não expõem senhas ou hashes.
- [x] Testes unitários cobrem PHC/parâmetros, senha correta/incorreta, salt independente, needsRehash e entradas inválidas.
- [x] Formatação, lint, typecheck, testes e build pertinentes executados.
- [x] CI remoto aprova o commit que contém o lockfile e o código desta Task.
- [x] Documentação e evidências atualizadas.

## Implementação

- `apps/api/src/auth/password-hash-options.ts`: centraliza os parâmetros baseline aprovados.
- `apps/api/src/auth/password-hasher.service.ts`: serviço de hash, verificação e avaliação de rehash.
- `apps/api/src/auth/password-hasher.service.spec.ts`: testes unitários de parâmetros/PHC, verificação, salt, rehash e entradas inválidas.
- `apps/api/src/app.module.ts`: registra e exporta o serviço.
- `apps/api/package.json`: declara `argon2@0.44.0`.

A implementação foi realizada primeiro no ZIP. A validação local completa não foi possível nesta sessão devido à ausência de Node.js 26.13.1, pnpm 12.18.0, conectividade ao registry e Docker. A CI Linux remota executou o runtime e os scripts oficiais do projeto; a execução final #116, associada ao commit do código e lockfile, foi aprovada com instalação frozen e todos os jobs concluídos com sucesso.

## Testes da Task

| Cenário | Tipo | Resultado atual | Evidência |
|---|---|---|---|
| Hash Argon2id com parâmetros aprovados | Unitário | APROVADO | CI #121 (main); 9 testes específicos passaram |
| Verificação de senha correta/incorreta | Unitário | APROVADO | CI #116; suíte completa aprovada |
| Salt aleatório por hash | Unitário | APROVADO | CI #116; teste específico passou |
| needsRehash para parâmetros antigos/variante diferente | Unitário | APROVADO | CI #116; testes específicos passaram |
| Entradas vazias | Unitário | APROVADO | CI #116; testes específicos passaram |
| Formatação, lint, typecheck e build | Qualidade | APROVADO | CI #116; todos os passos passaram |
| Instalação frozen | Instalação | APROVADO | CI #116; pnpm install --frozen-lockfile passou |

## Limitações do ambiente local

- Sistema: Debian 13 x86_64.
- Node disponível: 22.16.0, incompatível com o requisito do projeto (`>=26.13.1 <27`).
- pnpm 12.18.0 ausente; DNS para `registry.npmjs.org` indisponível.
- Docker/Compose ausentes.
- Não há dependências instaladas no ZIP. Não reutilizar binários Windows no Linux nem fabricar entradas de lockfile.
- Testes, typecheck, lint e build específicos da Task não foram executados localmente.

## Evidências de CI e continuidade

- Commit-base remoto confirmado: `9a07e59f7352d18d980ac6e87611b29723abe199`.
- CI baseline #110: [execução GitHub Actions](https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46272425076), conclusão `success`. Os passos Install dependencies (frozen), Generate Prisma Client, Check formatting, Lint, Typecheck, Test e Build passaram no HEAD anterior à inclusão da TASK-009. Portanto, essa execução valida a baseline do repositório, não esta Task.
- CI específica #116 da PR: [execução GitHub Actions](https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46277385754), commit `d96be4af6b011423eb4ab2dc5782154498186739`, conclusão `success`.
- PR #6 integrada por squash. Commit publicado na main: `874ccb2d4c45e0317fb11a67524d4d998966d3b7`.
- CI #121 da main: [execução GitHub Actions](https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46277832280), conclusão `success`. Instalação frozen, build nativo do argon2, Prisma Client, formatação, lint, typecheck, testes e build passaram.
- Commit de atualização documental para a revisão: `bf49948bda34ada7f10e6bbb035d636b098c836a`.
- A CI usa Node.js 26.13.1, pnpm 12.18.0 e PostgreSQL 17 no runner Ubuntu; será a fonte de validação remota para este fluxo.

## Próximos passos

1. TASK-009 concluída e integrada.
2. Manter o ZIP atualizado como pacote de continuidade.
3. Continuar FEAT-003 por Tasks seguintes, respeitando decisões ainda pendentes e aprovações necessárias.


## Ajuste de instalação identificado na CI

- A execução CI #111 identificou que o pnpm 12 bloqueia scripts de build não aprovados por padrão (`ERR_PNPM_IGNORED_BUILDS`) e apontou `argon2@0.44.0`. O ajuste foi validado na CI #116.
- O workspace passou a permitir explicitamente o script nativo somente para `argon2`, em `pnpm-workspace.yaml` (`allowBuilds.argon2: true`). A proteção global de scripts permanece ativa.
- A instalação e o build nativo foram validados no runner Linux com Node.js 26.13.1 e pnpm 12.18.0.
