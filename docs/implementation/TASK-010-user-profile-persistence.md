# TASK-010 — Persistência de contas e perfis de usuário

- **Feature:** FEAT-003 — Autenticação, sessão e proteção contra abuso
- **Estado:** DONE
- **Data:** 2026-11-29
- **Requisitos relacionados:** seção 5 de `docs/02-functional-requirements.md`; modelo conceitual em `docs/07-data-model.md`; ADR-0008; ADR-0012
- **Dependências:** PostgreSQL/Prisma (FEAT-002); `PasswordHasherService` (TASK-009)

## Objetivo e escopo

Materializar no PostgreSQL o modelo inicial de contas e perfis de cliente/prestador e disponibilizar operações de persistência transacionais para criar esses registros. O serviço recebe senha em texto somente na camada de aplicação, gera o hash Argon2id com o serviço aprovado na TASK-009 e persiste exclusivamente o hash.

### Modelo técnico adotado

- `User`: nome completo, e-mail original aparado, e-mail normalizado, hash da senha, papel, data de confirmação de e-mail e timestamps.
- `ClientProfile`: relação 1:1 com User e telefone opcional.
- `ProviderProfile`: relação 1:1 com User, nome profissional/comercial, descrição dos serviços, telefone, cidade/estado opcionais, categorias e modalidades atendidas.
- Papéis persistidos: `CLIENT`, `PROVIDER`, `ADMIN` e `SUPER_ADMIN`. As operações públicas desta Task criam somente `CLIENT` ou `PROVIDER`; provisionamento administrativo não faz parte do escopo.
- Normalização de identidade: remover espaços externos e aplicar lowercase para produzir `emailNormalized`, usado na unicidade e futura busca de autenticação. Preservar o e-mail aparado em `email`; não remover pontos ou sufixos `+` nem aplicar regras específicas de provedores.
- `emailVerifiedAt` começa nulo; esta Task não confirma e-mail nem cria tokens.
- User e perfil são criados na mesma transação. Falha na criação do perfil não pode deixar User órfão.

### Fora do escopo

- Endpoints HTTP de cadastro/login/logout.
- Tokens e mecanismos locais de verificação de e-mail e recuperação de senha.
- Sessões, cookies e CSRF.
- Estados de bloqueio administrativo, desativação/encerramento de conta e suas transições.
- Ativação/desativação pública do perfil do prestador e busca de prestadores.
- Contadores progressivos, atraso de resposta, rate limiting específico e controles de admissão/concorrência.
- Provisionamento de ADMIN/SUPER_ADMIN.

Esses itens permanecem sujeitos aos respectivos requisitos, ADRs e Tasks. Não criar estados ou comportamentos não aprovados.

## Critérios de conclusão

- [x] Prisma define User, ClientProfile e ProviderProfile com relações e constraints adequadas.
- [x] Migração SQL cria tabelas, enums, índices e chaves estrangeiras.
- [x] E-mail normalizado é único; e-mail original aparado é preservado.
- [x] Serviço cria cliente e prestador atomicamente e usa `PasswordHasherService`.
- [x] Apenas hash Argon2id é persistido; `emailVerifiedAt` permanece nulo na criação.
- [x] Operações públicas não permitem criar papéis administrativos.
- [x] Testes de integração usam PostgreSQL real para criação, relações, unicidade e rollback/ausência de órfãos.
- [x] CI aplica migrações no banco de teste antes dos testes de integração.
- [x] Formatação, lint, typecheck, testes e build aprovados na CI remota com instalação frozen.
- [x] Documentação e ZIP atualizados.

## Validação

O ambiente local desta sessão não possui Node.js 26.13.1, pnpm 12.18.0 ou Docker e não resolve o registry npm. Executar verificações estáticas locais possíveis e usar a CI Linux oficial como validação remota controlada, conforme a seção 4.5.1 de `docs/11-development-guidelines.md`. A aprovação deve estar vinculada ao commit final com lockfile frozen e migração aplicada no banco de teste. Testes que a CI não executar permanecem bloqueados ou N/A, sem inferir aprovação.

## Arquivos e implementação inicial

- `apps/api/prisma/schema.prisma`: enums UserRole, ServiceCategory e ServiceMode; modelos User, ClientProfile e ProviderProfile.
- `apps/api/prisma/migrations/20261129193000_user_profile_persistence/migration.sql`: criação das tabelas, índices, constraints e relações.
- `apps/api/prisma/migrations/migration_lock.toml`: provedor PostgreSQL.
- `apps/api/src/users/user-profile.service.ts`: criação transacional de contas CLIENT e PROVIDER com hash Argon2id.
- `apps/api/src/users/user-profile.service.spec.ts`: testes unitários da normalização de e-mail.
- `apps/api/src/users/user-profile.integration.spec.ts`: testes de integração com PostgreSQL real.
- `apps/api/src/app.module.ts`: registro e exportação do serviço.
- `.github/workflows/ci.yml`: aplicação das migrações no banco de teste.

## Resultado local inicial

- JSON/YAML e verificações estáticas de documentação podem ser executados no ambiente atual.
- Prisma validate/generate, typecheck oficial, lint, testes e build ainda não foram executados localmente: Node.js disponível é 22.16.0, pnpm 12.18.0 e Docker estão ausentes e não há DNS para o registry.
- A CI #125 da PR executou com Node.js 26.13.1, pnpm 12.18.0 e PostgreSQL 17; migração aplicada, Prisma Client gerado, formatação, lint, typecheck, testes e build passaram. A validação local oficial permanece bloqueada neste ambiente.


## Evidência CI — 2026-11-29

- CI #125: https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46279017145 — `success`, commit `5009411861548103ef6d5a1cfb30773436eebe4e`.
- A migration `20261129193000_user_profile_persistence` foi aplicada com sucesso no PostgreSQL 17 dedicado de teste.
- Prisma Client gerado; formatação, lint, typecheck e build aprovados.
- Testes: 7 arquivos e 22 testes aprovados, incluindo 4 testes de integração do `UserProfileService` executados contra PostgreSQL real.
- A execução inicial #124 falhou somente no Prettier para o import de tipos do serviço; a formatação foi corrigida no ZIP e a execução #125 passou.
- A Task permanece `IN_REVIEW` até integração na `main` e aprovação da CI correspondente da branch principal.


## Evidência CI final — 2026-11-29

- CI #127: https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46279270128 — `success`, commit `c36f9180b6b3967aeb5a227f74e3aa5291b34977`.
- Migration aplicada no PostgreSQL 17 dedicado; Prisma Client gerado; formatação, lint, typecheck e build aprovados.
- Testes: 7 arquivos e 23 testes aprovados, incluindo 5 testes de integração do `UserProfileService` contra PostgreSQL real.
- O teste de rollback provoca falha na persistência do perfil após a criação do User dentro da transação e confirma que nenhum User órfão permanece.
- A execução #124 falhou apenas na formatação do import de tipos; corrigida antes da #125. A execução #127 valida também o teste de rollback.
- Task em `IN_REVIEW`, aguardando integração na `main` e aprovação da CI da branch principal.


## Evidência pós-merge — 2026-11-29

- PR #8 integrada por squash: https://github.com/CampiteliRafael/ponte-servicos/pull/8.
- Commit da `main`: `5c8b3ea3af4a315106c742da676058ef334eab70`.
- CI #131 da `main`: https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46279485757 — `success`. Migração PostgreSQL, Prisma Client, formatação, lint, typecheck, 23 testes e build aprovados.
- TASK-010 concluída. Estados de conta, sessões, tokens, endpoints HTTP, ativação pública de perfil, rate limiting específico e provisionamento administrativo permanecem fora desta Task.
