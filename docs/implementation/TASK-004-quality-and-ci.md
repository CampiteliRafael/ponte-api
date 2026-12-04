# TASK-004 — Qualidade e CI

- **Feature:** FEAT-001
- **Estado:** DONE
- **Data:** 2026-11-28
- **Requisitos relacionados:** preparação técnica; docs/08-testing-and-ci.md; ADR-0015
- **Dependências:** manifests das aplicações (TASK-002 e TASK-003); TASK-001 concluída, com lockfile versionado e instalação frozen validada.

## Objetivo e escopo

Disponibilizar ferramentas e scripts comuns de formatação, lint, typecheck e testes automatizados para o monorepo, além de preparar a validação contínua no GitHub Actions quando a instalação determinística estiver disponível.

Incluído:
- Prettier independente do ESLint.
- ESLint flat config com typescript-eslint.
- Vitest como executor comum.
- Scripts de qualidade na raiz.
- Teste unitário inicial para o endpoint técnico da API.
- Workflow GitHub Actions em `.github/workflows/ci.yml`, com execução em push na `main` e Pull Requests direcionados à `main`.
- Documentação e decisão técnica registradas.

Fora do escopo nesta etapa:
- Testes de domínio, integração com banco/Redis e E2E, pois ainda não há funcionalidades ou infraestrutura implementadas.
- Testes de UI com browser/DOM, pois a página web atual é somente um placeholder sem comportamento próprio.
- Alterações em regras de negócio.

## Critérios de conclusão

- [x] Ferramentas selecionadas e decisão registrada em ADR-0015.
- [x] Prettier configurado com verificação não destrutiva.
- [x] ESLint configurado com flat config para TypeScript.
- [x] Vitest configurado na raiz.
- [x] Script de teste inicial da API criado.
- [x] Scripts comuns executados localmente sem erros.
- [x] Teste unitário executado localmente com sucesso.
- [x] Formatação verificada localmente.
- [x] Lint executado localmente sem erros.
- [x] Typecheck e builds das duas aplicações revalidados após a configuração.
- [x] Instalação frozen validada (TASK-001) em 2026-11-28.
- [x] Workflow GitHub Actions criado com instalação frozen e verificações de qualidade.
- [x] Workflow GitHub Actions executado com sucesso no GitHub (run #15, commit `0d1cc7f`, 2026-11-28).
- [x] Documentação e evidências locais e de CI revisadas.

## Implementação

Arquivos criados:
- eslint.config.mjs
- .prettierrc.json
- .prettierignore
- vitest.config.ts
- apps/api/src/app.controller.spec.ts
- docs/adr/0015-quality-tooling.md
- `.github/workflows/ci.yml`.

Arquivos atualizados:
- package.json da raiz com scripts e dependências comuns.
- docs/08-testing-and-ci.md.
- docs/adr/README.md.

Arquivos atualizados:
- README.md com comandos comuns e resultados locais validados.
- docs/09-environment-and-operations.md com comandos operacionais e resultados de validação local.

Validação local realizada em 2026-11-28 pelo responsável pelo projeto: `pnpm format:check` e `pnpm lint` concluíram sem erros; `pnpm typecheck` concluiu para web e API; `pnpm test` aprovou 1 arquivo e 1 teste; `pnpm build` compilou Next.js e NestJS sem erros. `pnpm format` foi executado para aplicar o padrão de formatação.

## Testes da Task

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Teste unitário do retorno técnico da API | Unitário | Aprovado | `pnpm test`: 1 arquivo e 1 teste aprovados em 2026-11-28 |
| Testes web | N/A nesta etapa | N/A | A página web é placeholder estático, sem lógica isolada ou interação; criar teste agora não validaria comportamento relevante |
| Integração/E2E | N/A nesta etapa | N/A | Não existem banco, Redis, módulos de domínio ou jornadas funcionais nesta Feature |

## Qualidade e documentação

- [x] pnpm format
- [x] pnpm format:check
- [x] pnpm lint
- [x] pnpm typecheck
- [x] pnpm test
- [x] pnpm build
- [x] Configuração e decisão técnica documentadas.
- [x] Workflow CI executado no GitHub.

## Limitações e riscos

- As dependências foram instaladas no ambiente local e as verificações descritas acima passaram.
- O lockfile foi versionado no commit `796dec7`; em 2026-11-28, `pnpm install --frozen-lockfile` passou com pnpm 12.18.0 e reconheceu os 3 projetos do workspace.
- A pré-condição da CI foi atendida. O workflow foi implementado e executado com sucesso no GitHub Actions (run #15, commit `0d1cc7f`, em 2026-11-28); todos os passos de qualidade foram aprovados.
- A configuração inicial do ESLint foca TypeScript e regras recomendadas; regras específicas de Next.js/React poderão ser adicionadas quando houver comportamento de interface que justifique.
- Nenhum comando de qualidade ou teste é declarado aprovado antes de sua execução.

## Evidências

- Versões verificadas em fontes oficiais e registros npm em 2026-11-28:
  - Vitest 5.1.2 e requisito de Node.js >=22.12.0 / Vite >=6.4.0.
  - Vite 6.4.6.
  - ESLint 10.16.0.
  - typescript-eslint 8.74.0, compatível com ESLint 10 e TypeScript 6.0.x.
  - Prettier 3.10.1.
- Base consultada: branch `main`, commit `796dec7a4619ea32409fd60284349766527a99be`.
- Evidência local informada pelo responsável em 2026-11-28: format:check, lint, typecheck, test e build passaram; 1 teste unitário aprovado.
