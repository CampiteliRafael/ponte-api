# ADR-0015 — Ferramentas de qualidade e testes automatizados

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

O monorepo contém aplicações Next.js e NestJS em TypeScript. As verificações precisam ser executáveis de forma centralizada, com baixa duplicação de ferramentas e sem introduzir infraestrutura antes de sua necessidade.

## Alternativas consideradas

- Testes: manter executores diferentes por aplicação ou adotar um executor comum.
- Lint: configurações específicas de cada framework ou configuração compartilhada baseada em ESLint flat config e typescript-eslint.
- Formatação: regras de formatação no linter ou ferramenta dedicada.

## Decisão

Adotar:
- Vitest 5 como executor comum de testes automatizados.
- SWC via `unplugin-swc` e `@swc/core` na configuração do Vitest para preservar metadados de decorators necessários à injeção de dependências do NestJS.
- ESLint 10 com configuração flat e typescript-eslint para análise estática TypeScript.
- Prettier 3 como ferramenta independente de formatação.
- Configuração e dependências dessas ferramentas na raiz do workspace, com scripts comuns.

Versões-base selecionadas em 2026-11-28:
- Vitest 5.1.2.
- Vite 6.4.6 como peer dependency explícita do Vitest.
- ESLint 10.16.0.
- typescript-eslint 8.74.0.
- Prettier 3.10.1.

O Vitest 5 requer Node.js >=22.12.0 e Vite >=6.4.0. O Node.js 26.13.1 aprovado pelo projeto atende ao requisito de runtime. O typescript-eslint 8.74.0 declara compatibilidade com ESLint 8, 9 e 10 e TypeScript >=4.8.4 <6.1.0, abrangendo TypeScript 5.9.3 e 6.0.3 usados pelas aplicações.

## Consequências

- Os comandos de qualidade podem ser executados a partir da raiz.
- O Vitest utiliza `unplugin-swc` com o tsconfig da API para transformar TypeScript/decorators do NestJS e emitir metadados de reflexão como `design:paramtypes`; sem isso, testes podem inicializar a aplicação com dependências injetadas indefinidas.
- `reflect-metadata` deve estar carregado antes da criação da aplicação NestJS nos testes de integração; a configuração `test.setupFiles` foi evitada porque causou falha de resolução do módulo virtual no Vitest/Vite deste projeto. O procedimento de diagnóstico está em `docs/08-testing-and-ci.md`.
- A suíte começa com testes unitários pequenos e determinísticos, sem banco de dados, Redis ou serviços externos.
- A API possui um teste unitário inicial para seu endpoint técnico.
- A aplicação web ainda não possui comportamento isolado que justifique um teste unitário próprio; essa camada fica N/A até surgir lógica ou componente com comportamento verificável.
- Prettier e ESLint permanecem separados para evitar sobreposição de responsabilidades.
- A configuração inicial de ESLint cobre TypeScript; regras específicas de framework poderão ser adicionadas quando houver necessidade comprovada.
- A CI depende de lockfile versionado e instalação frozen; não deve ser habilitada antes dessa condição.

## Revisão

Reavaliar quando surgirem componentes React com comportamento relevante, regras de domínio, testes de integração/E2E ou incompatibilidades verificadas entre as ferramentas e a stack.

## Referências

- https://vitest.dev/guide/
- https://vitest.dev/guide/migration/
- https://eslint.org/docs/latest/use/getting-started/
- https://typescript-eslint.io/users/dependency-versions/
- https://prettier.io/docs/
