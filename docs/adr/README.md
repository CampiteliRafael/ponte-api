# Architecture Decision Records (ADR)

ADRs registram decisões técnicas relevantes e seus impactos.

## Estados
- **Proposed:** em discussão, ainda não adotada.
- **Accepted:** decisão adotada.
- **Superseded:** substituída por outra decisão.
- **Deprecated:** deixou de ser recomendada.

## Como registrar
Copie o modelo abaixo para o próximo arquivo numerado.

```markdown
# ADR-NNNN — Título

- **Estado:** Proposed | Accepted | Superseded | Deprecated
- **Data:** AAAA-MM-DD

## Contexto
Qual problema ou decisão precisa ser resolvida?

## Alternativas consideradas
Quais opções foram avaliadas e por quê?

## Decisão
O que foi escolhido?

## Consequências
Benefícios, custos, riscos e limitações.

## Revisão
Quais evidências ou mudanças justificariam rever a decisão?
```

Decisões devem ser pequenas, explícitas e atualizadas quando substituídas. Uma ADR não substitui os documentos de arquitetura, requisitos ou operação.

## Decisões registradas

- [ADR-0001 — Gateway Juntos Se Faz Staging](./0001-gateway-juntos-se-faz-staging.md)
- [ADR-0002 — Estilo arquitetural inicial](./0002-modular-monolith.md) — Accepted.
- [ADR-0003 — Linguagem compartilhada e framework do frontend](./0003-typescript-nextjs-frontend.md) — Accepted.
- [ADR-0004 — Framework do backend: NestJS](./0004-nestjs-backend.md) — Accepted.
- [ADR-0005 — Banco de dados relacional: PostgreSQL](./0005-postgresql-database.md) — Accepted.
- [ADR-0006 — ORM e migrações: Prisma](./0006-prisma-orm.md) — Accepted.
- [ADR-0007 — Organização do repositório e gerenciador de pacotes](./0007-pnpm-workspaces-monorepo.md) — Accepted.
- [ADR-0008 — Autenticação por e-mail, senha e sessão via cookie](./0008-authentication-session-cookies.md) — Accepted.
- [ADR-0009 — Persistência de sessões e processamento assíncrono](./0009-session-storage-and-async-processing.md) — Accepted.
- [ADR-0010 — Proteção CSRF por token e validação de origem](./0010-csrf-token-and-origin-validation.md) — Accepted.
- [ADR-0011 — Comunicação do navegador com a API por BFF no Next.js](./0011-nextjs-bff-to-nestjs.md) — Accepted.
- [ADR-0012 — Hash de senhas com Argon2id](./0012-password-hashing-argon2id.md) — Accepted.
- [ADR-0013 — Limitação progressiva de tentativas de autenticação](./0013-progressive-auth-rate-limiting.md) — Accepted.
- [ADR-0014 — Invalidação e gerenciamento de sessões](./0014-session-revocation-and-management.md) — Accepted.
- [ADR-0015 — Ferramentas de qualidade e testes automatizados](./0015-quality-tooling.md) — Accepted.
- [ADR-0016 — Atraso progressivo para tentativas inválidas durante penalidade de autenticação](./0016-progressive-invalid-login-response-delay.md) — Accepted.
- [ADR-0017 — Admissão global de verificações Argon2id](./0017-global-argon2id-admission.md) — Accepted.
- [ADR-0018 — Versionamento e rotação de chaves HMAC para identificadores de autenticação](./0018-versioned-auth-hmac-identifiers.md) — Accepted.
