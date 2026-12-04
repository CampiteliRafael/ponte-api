# TASK-011 — Ciclo de vida do token de verificação de e-mail

- **Feature:** FEAT-003 — Autenticação, sessão e proteção contra abuso
- **Estado:** DONE
- **Data:** 2026-11-29
- **Requisitos relacionados:** seção 5.6 de `docs/02-functional-requirements.md`; DEC-006; modelo em `docs/07-data-model.md`
- **Dependências:** TASK-010 — Persistência de contas e perfis de usuário

## Objetivo e escopo

Implementar o primitivo interno de ciclo de vida de tokens de verificação de e-mail, sem expor um fluxo de entrega. A decisão posterior do responsável mantém verificação de e-mail desativada e apenas simulada: nenhum endpoint de emissão, link/token ao usuário, envio ou confirmação real deverá ser habilitado nesta Feature.

### Modelo técnico adotado

- Gerar token aleatório com 32 bytes criptograficamente seguros, codificado em Base64URL.
- Persistir somente SHA-256 hexadecimal do token; nunca armazenar o valor original.
- Validade fixa de 24 horas a partir da emissão.
- Ao emitir um novo token para o mesmo usuário, invalidar tokens anteriores ainda não usados.
- Consumir token e atualizar `emailVerifiedAt` na mesma transação.
- Consumo atômico: chamadas concorrentes não podem validar o mesmo token mais de uma vez.
- Após confirmar o e-mail, invalidar outros tokens ainda ativos do usuário.
- O primitivo existente retorna o token somente ao chamador interno; ele não pode ser conectado a endpoint público, mecanismo local de depuração, logs ou entrega nesta Feature. Como o fluxo está desativado, não chamar `issueToken` em jornadas reais.

## Fora do escopo

- Endpoints HTTP para cadastro, reenvio e confirmação.
- A disponibilização de links/tokens foi explicitamente desativada pelo responsável; não implementar mecanismo local/restrito nesta Feature.
- Rate limiting específico para cadastro, reenvio e confirmação.
- Recuperação de senha e seus tokens.
- Sessões, CSRF, login, bloqueios progressivos, estados de conta e provisionamento administrativo.

A entrega de links/tokens e o envio de e-mails estão desativados, não são pendências técnicas desta Feature e não devem ser implementados. A ativação futura exige nova aprovação. O serviço de token permanece um primitivo interno já testado, sem integração com jornadas ou endpoints.

## Critérios de conclusão

- [x] Prisma define `EmailVerificationToken` com hash único, validade, uso, invalidação e relação com User.
- [x] Migração PostgreSQL cria tabela, índices e chave estrangeira.
- [x] Tokens usam 256 bits aleatórios e somente SHA-256 é persistido.
- [x] Validade de 24 horas e invalidação do token anterior são aplicadas.
- [x] Confirmação consome o token uma única vez e atualiza `emailVerifiedAt` atomicamente.
- [x] Chamadas concorrentes não conseguem consumir o mesmo token.
- [x] Tokens expirados, usados, invalidados ou malformados são rejeitados com erro genérico.
- [x] Testes de integração usam PostgreSQL real para emissão, substituição, validade, uso único e concorrência.
- [x] CI aplica migrações no banco de teste antes dos testes de integração.
- [x] Formatação, lint, typecheck, testes e build aprovados na CI remota com instalação frozen.
- [x] Documentação e registro de implementação atualizados no GitHub.

## Validação

### Evidências locais informadas pelo responsável

Em 2026-11-29, o responsável executou no Windows/PowerShell, a partir do clone local, a sequência `pnpm check`, após validar/gerar o Prisma Client e aplicar as migrations no banco PostgreSQL dedicado de teste.

Resultado informado:
- Prettier: aprovado.
- ESLint: aprovado.
- Typecheck Web e API: aprovado.
- Vitest: 9 arquivos aprovados; 33 testes aprovados, sem falhas.
- Build Next.js/Web: aprovado.
- Build NestJS/API: comando `nest build` concluído e retornou ao prompt sem erro.

Essas evidências são resultados reportados pelo responsável e não uma execução realizada pelo assistente. A validação local foi executada em Windows; não comprova por si só testes Docker/Compose ou equivalência com Linux.

### Validação remota

A CI #151 foi executada no SHA `c1e4d3fd928f8102a3257404fa991afe4f2734bb`, que contém o código integrado da TASK-011. O job `Quality checks` concluiu com sucesso: aplicou migrations PostgreSQL, gerou Prisma Client, aprovou formatação, lint, typecheck, 33 testes em 9 arquivos (incluindo 7 testes de integração de email verification) e builds Web/API. Evidência: https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46302254611.

O procedimento atual é GitHub-first, conforme a seção 4.5 de `docs/11-development-guidelines.md`; ZIP não é mais requisito de implementação ou continuidade.

## Arquivos e implementação inicial

- `apps/api/prisma/schema.prisma`: relação `User.emailVerificationTokens` e modelo `EmailVerificationToken`.
- `apps/api/prisma/migrations/20261129203000_email_verification_tokens/migration.sql`: persistência de tokens.
- `apps/api/src/users/email-verification.service.ts`: emissão, hash, invalidação e confirmação atômica.
- `apps/api/src/users/email-verification.service.spec.ts`: testes unitários do formato/hash.
- `apps/api/src/users/email-verification.integration.spec.ts`: testes de integração com PostgreSQL real.
- `apps/api/src/app.module.ts`: registro do serviço.

## Progresso e evidências

- TASK-009 concluída; TASK-010 concluída e integrada à `main` pelo commit `5c8b3ea3af4a315106c742da676058ef334eab70`, CI #131 aprovada.
- A implementação da TASK-011 foi integrada à `main` pela PR #10 (merge commit `fedabecd6fa8b6934e50cc4448a94b699c6fd9aa`); o commit `80768124f06d97028a19114148abda7e94a187ba` contém ajuste posterior de formatação.
- As verificações locais reportadas pelo responsável passaram: 33/33 testes, typecheck, lint, formatação e builds Web/API. A CI remota #151 também aprovou 33/33 testes, incluindo os 7 testes de integração da TASK-011 com PostgreSQL real.
- Nenhum mecanismo local de entrega de links será criado; o fluxo permanece desativado e demonstrativo.
