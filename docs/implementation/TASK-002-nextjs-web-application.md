# TASK-002 — Aplicação web Next.js

- **Feature:** FEAT-001
- **Estado:** DONE
- **Data:** 2026-11-28
- **Requisitos relacionados:** preparação técnica; ADR-0003 (TypeScript/Next.js); DEC-005 (monorepo pnpm); ADR-0011 (BFF/Proxy)
- **Dependências:** estrutura raiz do workspace; Node.js 26.13.1; pnpm 12.18.0

## Objetivo e escopo

Criar a aplicação web mínima em `apps/web`, utilizando a versão aprovada do Next.js e React 19, com App Router, TypeScript estrito e scripts próprios para desenvolvimento, build, inicialização e verificação de tipos.

Incluído:
- Manifesto privado da aplicação e dependências da stack web.
- Configuração TypeScript e configuração mínima do Next.js.
- Layout raiz, página inicial provisória e estilos globais mínimos.
- Scripts `dev`, `build`, `start` e `typecheck`.

Fora do escopo:
- Implementação do BFF/Proxy e comunicação com a API NestJS.
- Autenticação, autorização, sessões e proteção CSRF.
- Componentes de domínio, telas funcionais e regras de negócio.
- Design System completo, testes automatizados e pipeline CI (TASK-004).
- Banco de dados, Prisma, Redis, BullMQ e Docker Compose.

## Critérios de conclusão

- [x] Aplicação localizada em `apps/web`, dentro do workspace aprovado.
- [x] Next.js fixado em 16.4.6 e React definido na linha 19.x.
- [x] App Router e TypeScript estrito configurados.
- [x] Scripts reais de desenvolvimento, build, start e typecheck declarados.
- [x] Instalação de dependências executada no ambiente local com pnpm 12.18.0 (confirmada pelo responsável).
- [x] Typecheck executado com sucesso.
- [x] Build de produção executado com sucesso.
- [x] Servidor de desenvolvimento iniciado localmente e rota `/` respondeu HTTP 200 (smoke test).

## Implementação

Arquivos criados:
- `apps/web/package.json`
- `apps/web/tsconfig.json`
- `apps/web/next.config.ts`
- `apps/web/next-env.d.ts`
- `apps/web/src/app/layout.tsx`
- `apps/web/src/app/page.tsx`
- `apps/web/src/app/globals.css`

A página inicial é apenas um placeholder técnico e não representa uma funcionalidade do produto. Nenhuma regra de negócio foi implementada.

## Testes da Task

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Revisão dos arquivos e dependências declaradas | Revisão | Aprovado | Arquivos registrados no commit desta Task |
| Typecheck | Estático | Aprovado | `pnpm --filter @ponte-servicos/web typecheck` executado localmente; `tsc --noEmit` concluído sem erros |
| Build Next.js | Build | Aprovado | `pnpm --filter @ponte-servicos/web build` concluiu a compilação, geração estática e otimização |
| Inicialização local | Smoke test HTTP | Aprovado | `pnpm --filter @ponte-servicos/web dev`; log local registrou `GET / 200` |

Testes unitários e de integração: N/A nesta Task, pois ainda não existem comportamentos de domínio nem infraestrutura de testes; a configuração de testes será tratada na TASK-004.

## Qualidade e documentação

- [x] Prettier format:check (validado posteriormente de forma centralizada na TASK-004).
- [x] Lint (validado posteriormente de forma centralizada na TASK-004).
- [x] Typecheck.
- [x] Build.
- [x] Documentação da aplicação e comandos iniciais atualizada.
- [x] Pendências de instalação e execução registradas.

## Limitações e riscos

- A pendência de lockfile e instalação determinística foi resolvida posteriormente na TASK-001.
- A instalação e os comandos `typecheck`, `build` e `dev` foram executados localmente; o servidor respondeu HTTP 200 na rota inicial.
- A implementação do BFF permanece fora do escopo desta Task; a aplicação web ainda não se comunica com a API.

## Evidências

- Commit de implementação: `83cf55551cf4e26d2d811eb4a1b00bcd7667dcb7`.
- Ambiente local: Node.js 26.13.1 e pnpm 12.18.0; instalação executada e confirmada pelo responsável.
- Typecheck: `pnpm --filter @ponte-servicos/web typecheck` — aprovado (`tsc --noEmit`).
- Build: `pnpm --filter @ponte-servicos/web build` — aprovado; Next.js 16.4.6 compilou e gerou as páginas estáticas.
- Smoke test: `pnpm --filter @ponte-servicos/web dev`; servidor pronto e `GET / 200`.
- Durante o build, Next.js ajustou `jsx` para `react-jsx` em `apps/web/tsconfig.json`, mudança esperada e mantida no ambiente local. O Next.js também atualizou `next-env.d.ts` com referências a tipos gerados; manter a alteração local gerada, sem editar manualmente o arquivo.
- `*.tsbuildinfo` é metadado incremental e foi incluído no `.gitignore`.
- Pendência externa à Task: lockfile versionado e instalação frozen continuam sob TASK-001. Lint e Prettier serão configurados/validados em TASK-004.
