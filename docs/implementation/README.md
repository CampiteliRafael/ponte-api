# Registros de Implementação

Cada funcionalidade ou conjunto coeso de mudanças deverá possuir um arquivo de check-in nesta pasta, seguindo o modelo abaixo.

## Modelo

```markdown
# [ID] — [Nome da entrega]

- **Estado:** PLANNED | IN_PROGRESS | IN_REVIEW | BLOCKED | DONE
- **Data:** AAAA-MM-DD
- **Requisitos relacionados:** RF-...
- **Dependências:** ...

## Objetivo
Descrever o resultado esperado.

## Alterações
- Backend:
- Frontend:
- Banco/migrações:
- Integrações:
- Documentação:

## Critérios de aceite
- [ ] ...

## Cenários e testes
| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| ... | Unitário/Integração/E2E | Aprovado/Reprovado/Bloqueado | ... |

## Verificações de qualidade
- [ ] Prettier format:check
- [ ] Lint
- [ ] Typecheck, quando aplicável
- [ ] Testes unitários
- [ ] Testes de integração
- [ ] Testes E2E, quando aplicável
- [ ] CI executado

## Limitações e riscos
Registrar itens não concluídos ou não aplicáveis, com justificativa.

## Evidências
Links para commits, PRs, relatórios ou capturas sanitizadas.
```


## Organização dos registros: Feature e Task

Use um registro de **Feature** para cada entrega funcional. Quando a Feature exigir etapas de implementação separáveis, mantenha registros de **Task** vinculados a ela. Não crie Tasks artificiais para mudanças triviais; o objetivo é dar rastreabilidade, não aumentar burocracia.

Feature e Task usam os estados `PLANNED`, `IN_PROGRESS`, `IN_REVIEW`, `BLOCKED` e `DONE`. Os critérios completos estão no [Guia de Implementação e Check-in](../03-implementation-and-documentation-guide.md).

### Modelo de Feature

```markdown
# [FEAT-ID] — [Nome da Feature]

- **Estado:** PLANNED | IN_PROGRESS | IN_REVIEW | BLOCKED | DONE
- **Data:** AAAA-MM-DD
- **Requisitos/regras:** RF-... / regra relacionada
- **Tasks:** [TASK-ID], [TASK-ID] (ou "não dividida")
- **Dependências:** ...

## Objetivo e escopo
Descrever o resultado funcional e o que está/ não está incluído.

## Critérios de aceite
- [ ] ...

## Cenários de validação integrada
| Cenário | Requisito | Tipo | Resultado | Evidência |
|---|---|---|---|---|
| ... | ... | Integração/E2E/Regressão | Pendente/Aprovado/Reprovado/Bloqueado/N/A | ... |

## Verificações da Feature
- [ ] Todas as Tasks vinculadas estão DONE, quando houver.
- [ ] Critérios de aceite validados no conjunto integrado.
- [ ] Testes de integração/E2E/regressão aplicáveis executados.
- [ ] Documentação revisada e atualizada.
- [ ] Limitações, riscos e itens N/A registrados.

## Evidências e pendências
Links de PRs, relatórios, commits e impedimentos.
```

### Modelo de Task

```markdown
# [TASK-ID] — [Nome da Task]

- **Feature:** [FEAT-ID]
- **Estado:** PLANNED | IN_PROGRESS | IN_REVIEW | BLOCKED | DONE
- **Data:** AAAA-MM-DD
- **Requisitos relacionados:** RF-...
- **Dependências:** ...

## Objetivo e escopo
Descrever a unidade de trabalho e seus limites.

## Critérios de conclusão
- [ ] ...

## Implementação
Arquivos/módulos afetados e resumo do que foi feito.

## Testes da Task
| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| ... | Unitário/Integração/Contrato/Regressão | Pendente/Aprovado/Reprovado/Bloqueado/N/A | ... |

## Qualidade e documentação
- [ ] Formatação, lint, typecheck e build pertinentes verificados.
- [ ] Documentação pertinente atualizada ou N/A justificado.
- [ ] Pendências e limitações registradas.

## Evidências
Links de PR, relatório ou referência da execução.
```

### Regras de atualização e conclusão

- Atualize o registro da Task ao iniciar, revisar, bloquear ou concluir seu trabalho.
- Ao concluir uma Task, registre os testes realmente executados e suas evidências. Não marque verificações não executadas como aprovadas.
- Atualize o registro da Feature conforme as Tasks avançam e após a validação integrada.
- Task `DONE` significa que apenas aquela unidade de trabalho foi concluída; não representa a entrega da Feature.
- Feature `DONE` exige todas as Tasks vinculadas em `DONE`, critérios de aceite atendidos no conjunto integrado e validações/documentação aplicáveis concluídas.
- Marque itens não aplicáveis como N/A e explique o motivo. Se uma verificação necessária estiver indisponível, mantenha a entrega parcial ou bloqueada.

## Fluxo de continuidade GitHub-first

O GitHub é a fonte de verdade para código, documentação, branches, commits, Pull Requests e evidências de CI. O assistente deve retomar o trabalho consultando o estado remoto atual e os registros desta pasta; não deve exigir ZIP, clone ou diretório temporário persistente.

Para cada Task, manter neste registro ou no arquivo específico:
- branch e SHA-base;
- PR e SHA(s) avaliados;
- commits de implementação e merge;
- workflows/jobs e resultado da CI;
- verificações locais executadas pelo responsável, identificadas como evidência externa ao assistente;
- verificações não cobertas pela CI, limitações, riscos e próximo passo.

A branch de trabalho deve ser criada a partir da referência atualizada da base. O merge só ocorre após a revisão do diff e a validação oficial aplicável. O estado remoto deve ser consultado novamente no início de cada nova etapa ou conversa.
## Features em andamento

- [FEAT-009 — Ocorrências, cancelamentos e decisões administrativas](./FEAT-009-occurrences-and-cancellations.md) — IN_REVIEW.

- [FEAT-008 — Experiência inicial pública e área privada](./FEAT-008-public-and-private-home.md) — IN_REVIEW.

- [FEAT-003 — Autenticação, sessão e proteção contra abuso](./FEAT-003-authentication-and-progressive-throttling.md) — IN_PROGRESS.
  - [TASK-009 — Serviço de hash de senhas Argon2id](./TASK-009-password-hashing-argon2id.md) — DONE.
  - [TASK-010 — Persistência de contas e perfis de usuário](./TASK-010-user-profile-persistence.md) — DONE.
  - [TASK-011 — Ciclo de vida do token de verificação de e-mail](./TASK-011-email-verification-token-lifecycle.md) — DONE.
  - [TASK-012 — Admissão global de verificações Argon2id](./TASK-012-global-argon2-admission.md) — DONE.
  - [TASK-013 — Derivação HMAC versionada para identificadores de autenticação](./TASK-013-versioned-auth-hmac-identifiers.md) — IN_PROGRESS.
  - [TASK-014 — Capacidade limitada para atraso progressivo de respostas de login](./TASK-014-bounded-progressive-login-response-delay.md) — IN_PROGRESS.
  - [TASK-015 — Resolução segura do IP do cliente atrás de proxies confiáveis](./TASK-015-trusted-proxy-client-ip-resolution.md) — IN_PROGRESS.
  - [TASK-016 — Modelagem e persistência de sessões e proteção contra abuso](./TASK-016-authentication-session-abuse-persistence.md) — IN_PROGRESS.
  - [TASK-017 — Jornadas HTTP e interface de autenticação](./TASK-017-authentication-http-and-web-flows.md) — IN_PROGRESS.

  - [TASK-007 — Integração da API e testes PostgreSQL](./TASK-007-api-database-integration.md) — DONE.
  - [TASK-008 — CI e operação de migrações](./TASK-008-ci-and-migrations.md) — DONE.

## Features concluídas

- [FEAT-007 — Notificações internas](./FEAT-007-internal-notifications.md) — DONE (PR #44; CI #1073).
- [FEAT-006 — Perfil público e descoberta de prestadores](./FEAT-006-provider-profiles-and-discovery.md) — DONE.
- [FEAT-005 — Contratação, execução e pagamentos Staging](./FEAT-005-payments-and-contract-lifecycle.md) — DONE.
- [FEAT-004 — Solicitações, propostas e aceite inicial](./FEAT-004-service-requests.md) — DONE (PR #40; validação integrada CI #1073).
- [FEAT-001 — Esqueleto inicial da aplicação](./FEAT-001-initial-application-skeleton.md) — DONE.
- [FEAT-002 — Fundação da persistência](./FEAT-002-persistence-foundation.md) — DONE.

## Tasks da FEAT-002

- [TASK-005 — PostgreSQL local com Docker Compose](./TASK-005-local-postgresql.md) — DONE.
- [TASK-006 — Integração do Prisma](./TASK-006-prisma-integration.md) — DONE.
- [TASK-007 — Integração da API e testes PostgreSQL](./TASK-007-api-database-integration.md) — DONE.
- [TASK-008 — CI e operação de migrações](./TASK-008-ci-and-migrations.md) — DONE.

## Registros existentes

- [DEC-003 — Escolha do banco de dados](./DEC-003-postgresql-database.md)
- [DEC-004 — Escolha do ORM e ferramenta de migrações](./DEC-004-prisma-orm.md)
- [DEC-005 — Organização do repositório e gerenciador de pacotes](./DEC-005-pnpm-workspaces-monorepo.md)
- [DEC-006 — Estratégia inicial de autenticação e governança de regras de negócio](./DEC-006-authentication-and-business-rule-governance.md)
- [DEC-007 — Armazenamento de sessões e filas assíncronas](./DEC-007-session-storage-and-async-queues.md)
- [DEC-008 — Estratégia de proteção CSRF](./DEC-008-csrf-protection-strategy.md)

A decisão de algoritmo de hash de senha está registrada no [ADR-0012 — Hash de senhas com Argon2id](../adr/0012-password-hashing-argon2id.md).

Regras:
- Não marcar testes como aprovados sem execução.
- Não incluir segredos ou dados pessoais reais.
- Só usar estado DONE após cumprir todos os critérios aplicáveis.
