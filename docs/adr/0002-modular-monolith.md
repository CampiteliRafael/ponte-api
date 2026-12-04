# ADR-0002 — Estilo arquitetural inicial

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

O projeto precisa entregar uma aplicação Full Stack funcional com vários domínios de negócio, integração externa, persistência, testes e documentação. A entrega é um desafio técnico com prazo e escopo limitados.

## Alternativas consideradas

- Monólito modular.
- Microserviços independentes.
- Arquitetura distribuída com serviços separados por domínio desde o início.

## Decisão

Adotar oficialmente um monólito modular, com fronteiras explícitas entre domínios e separação de responsabilidades entre apresentação, aplicação, domínio e infraestrutura. A solução será organizada como um monólito modular NestJS para a API, acompanhado da aplicação web Next.js no mesmo monorepo pnpm; os módulos de domínio permanecerão separados logicamente, sem serviços distribuídos independentes neste estágio.

## Consequências

- Menor complexidade operacional e de deploy.
- Transações e consistência entre módulos mais simples.
- Testes e desenvolvimento locais mais diretos.
- Necessidade de proteger fronteiras internas para evitar acoplamento.
- Extração futura de serviços só será considerada diante de necessidade mensurável.

## Revisão

Revisar quando requisitos concretos ou evidências de operação demonstrarem necessidade de isolamento operacional, escala independente ou deploy separado. A decisão não impede uma extração futura, mas ela deverá ser justificada por necessidade mensurável e registrada em novo ADR.
