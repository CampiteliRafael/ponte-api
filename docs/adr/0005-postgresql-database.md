# ADR-0005 — Banco de dados relacional: PostgreSQL

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

A plataforma mantém dados relacionais ligados a usuários, perfis, solicitações, propostas, contratos, pagamentos em etapas, tentativas, ocorrências, notificações e auditoria. O fluxo financeiro exige consistência transacional, integridade referencial e restrições para impedir estados inválidos. O histórico de pagamentos precisa permanecer na própria aplicação, pois o gateway selecionado opera em Staging simulado e não oferece persistência de negócio para a plataforma.

## Alternativas consideradas

- **PostgreSQL:** banco relacional com transações, integridade referencial, constraints, índices e recursos maduros para consultas relacionais.
- **Outros bancos relacionais:** poderiam atender aos requisitos, mas não foram selecionados nesta decisão.
- **Bancos NoSQL:** oferecem modelos flexíveis, porém não representam vantagem clara para o conjunto de relacionamentos e invariantes transacionais do produto.

## Decisão

Adotar **PostgreSQL** como banco de dados relacional da aplicação.

Esta decisão não escolhe ORM, query builder, driver, ferramenta de migrações, versão do servidor, estratégia de hospedagem ou topologia de execução. Esses pontos serão avaliados separadamente.

## Consequências

### Benefícios
- Transações e constraints para preservar integridade de contratos e pagamentos.
- Chaves estrangeiras e índices para relacionamentos e consultas.
- Adequação a valores monetários armazenados em unidades inteiras e moeda.
- Ecossistema maduro e suporte amplo nas ferramentas Node.js/NestJS.

### Custos e cuidados
- Exige modelagem relacional e migrações versionadas.
- Índices e constraints devem ser definidos conforme consultas e invariantes reais.
- Transações e controle de concorrência devem ser projetados nos casos de uso críticos.
- A estratégia de backup, restauração e operação será documentada quando o ambiente for definido.

## Revisão

Revisar a decisão se requisitos concretos de escala, disponibilidade, consistência ou infraestrutura demonstrarem incompatibilidade relevante com PostgreSQL.