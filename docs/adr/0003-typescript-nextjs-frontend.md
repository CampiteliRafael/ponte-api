# ADR-0003 — Linguagem compartilhada e framework do frontend

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

A stack precisa atender ao desafio Full Stack, permitir uma interface web funcional e manter uma base tecnológica coerente entre frontend e backend. A escolha deve ser incremental: aprovar o que já foi decidido sem presumir componentes ainda não discutidos.

## Alternativas consideradas

### Linguagem
- TypeScript em frontend e backend.
- Linguagens diferentes em cada camada.

### Framework do frontend
- Next.js.
- React com Vite.

## Decisão

- Utilizar **TypeScript tanto no frontend quanto no backend**.
- Utilizar **Next.js** como framework da aplicação web frontend.

A decisão não define ainda o framework/runtime do backend, banco de dados, ORM, gerenciador de pacotes, monorepo, estratégia de autenticação ou infraestrutura.

## Consequências

- A tipagem estática será compartilhada como linguagem entre as camadas, embora os contratos ainda precisem ser definidos e validados explicitamente.
- O Next.js fornece estrutura React e recursos integrados para a aplicação web.
- A escolha do Next.js não significa que seus Route Handlers serão automaticamente o backend principal; essa fronteira será decidida ao selecionar a tecnologia da API.
- A stack permanece parcialmente definida até as decisões pendentes serem aprovadas.

## Revisão

Revisar se requisitos técnicos ou evidências da implementação demonstrarem limitações relevantes. As decisões pendentes devem ser registradas em ADRs próprios ou em atualização deste registro quando forem diretamente relacionadas.
