# FEAT-009 — Ocorrências, cancelamentos e decisões administrativas

- **Estado:** IN_REVIEW
- **Data:** 2026-12-01
- **Requisitos/regras:** seção 6 de `docs/02-functional-requirements.md`; seção 7 para permissões administrativas
- **Tasks:** TASK-018 — Fundação persistente de ocorrências e cancelamentos
- **Dependências:** FEAT-003, FEAT-004, FEAT-005 e FEAT-007

## Objetivo e escopo

Adicionar ao MVP os registros persistentes e os fluxos necessários para cancelar contratações, registrar ocorrências vinculadas, preservar mensagens e evidências, permitir decisão humana administrativa e registrar contestações/revisões.

Reembolsos reais não serão declarados concluídos sem confirmação do gateway; o Staging continuará identificado como simulação.

## Tasks

- [x] TASK-018 — Fundação persistente de ocorrências e cancelamentos — IN_REVIEW.
- [x] API de abertura, resposta, mensagens e anexos.
- [x] Decisão, revisão, encerramento e auditoria administrativa.
- [x] Cancelamento consensual e efeitos financeiros.
- [x] Interface web e jornada E2E integrada validadas localmente.
- [x] Governança ADMIN/SUPER_ADMIN, pesquisa de usuários e revisão de bloqueios.

## Critérios de aceite

- [x] Ocorrência vinculada a uma contratação elegível; a abertura fora da janela permitida é recusada.
- [x] Ocorrências distintas podem coexistir para fatos diferentes na mesma contratação.
- [x] Mensagens e anexos ficam no histórico; o acesso às evidências exige autorização.
- [x] A outra parte pode responder no prazo; ausência de resposta não cria decisão automática de culpa.
- [x] ADMIN registra a decisão inicial; a revisão pode ser atribuída a outro ADMIN.
- [x] A parte afetada pode solicitar uma revisão dentro do prazo permitido.
- [x] Cancelamento consensual exige confirmação explícita das duas partes.
- [x] Reembolso só é considerado confirmado após resposta de reembolso do Staging; o resultado continua identificado como simulado.
- [x] Eventos relevantes geram notificações internas.

## Estado atual

Os fluxos de ocorrência, cancelamento e governança administrativa estão implementados na branch local `feat/mvp-final-delivery`. O cadastro de ADMIN usa senha aleatória temporária, exibida uma única vez, e exige sua troca antes de qualquer operação autenticada, exceto troca de senha e logout; a troca revoga todas as sessões da senha temporária. A criação do primeiro SUPER_ADMIN é feita por comando de provisionamento controlado, sem rota pública: executar `pnpm --filter @ponte-servicos/api build`, configurar `SUPER_ADMIN_BOOTSTRAP_NAME`, `SUPER_ADMIN_BOOTSTRAP_EMAIL` e `SUPER_ADMIN_BOOTSTRAP_PASSWORD` (mínimo de 16 caracteres) no ambiente e executar `pnpm --filter @ponte-servicos/api bootstrap:super-admin`. O comando falha se já houver um SUPER_ADMIN e não imprime a senha.

O painel SUPER_ADMIN permite pesquisar, atualizar, ativar e desativar contas ADMIN; contas com ocorrências abertas atribuídas não podem ser desativadas antes da reatribuição. ADMIN e SUPER_ADMIN podem pesquisar CLIENT/PROVIDER e bloquear/desbloquear contas com justificativa e auditoria. O usuário bloqueado pode solicitar revisão após validar e-mail e senha (sem criar sessão); o pedido não altera o bloqueio. Um código aleatório permite consultar o resultado e é armazenado no banco somente como hash. A decisão de revisão exige justificativa e, quando há outro administrador ativo, não pode ser feita por quem aplicou o bloqueio.

## Validação local

- `pnpm test` passou com 265 testes aprovados e 1 ignorado.
- `pnpm lint`, `pnpm typecheck`, `pnpm build` e Prettier nos arquivos alterados passaram.
- `pnpm test:e2e` passou com 15 jornadas Chromium em 1 worker usando um banco PostgreSQL isolado recém-criado; as 16 migrations foram aplicadas e o banco temporário foi removido após a execução.
- A jornada integrada cobre cadastro das partes, contratação, ocorrência com evidências, resposta, ocorrência distinta, decisão inicial, revisão por outro ADMIN, cancelamento consensual confirmado pelas duas partes e consulta/bloqueio/revisão de conta.
- Após acrescentar o fluxo de bloqueio e revisão de conta ao cenário, `pnpm test:e2e e2e/occurrences.spec.ts` passou com 1 teste.
- O teste do gateway valida que somente uma resposta explícita `refunded` em Staging é aceita como confirmação simulada; não comprova estorno financeiro real.
- `pnpm check` continua falhando no Prettier global por arquivos existentes fora de formatação; os arquivos alterados nesta entrega passam na verificação direcionada. Não foi feita reformatagem abrangente.
- A execução E2E emitiu um aviso não bloqueante de depreciação do pacote `pg` sobre chamadas concorrentes a `client.query()`; não foi investigado por estar fora do escopo desta correção.
- A CI para um SHA final ainda não foi executada. As alterações permanecem locais, sem commit e sem push, conforme solicitado.

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Persistência das tabelas e estados de ocorrência/cancelamento | Integração PostgreSQL | Aprovado localmente | `occurrence-persistence.integration.spec.ts` |
| Abrir ocorrência, anexar evidência, responder, registrar fatos distintos e concluir decisão/revisão | E2E Chromium | Aprovado localmente | `e2e/occurrences.spec.ts` |
| Cancelamento consensual confirmado por ambas as partes | E2E Chromium | Aprovado localmente | `e2e/occurrences.spec.ts` |
| Bloquear CLIENT, solicitar revisão, consultar código e revogar bloqueio por outro ADMIN | E2E Chromium | Aprovado localmente | `e2e/occurrences.spec.ts` |
| Aceitar somente confirmação simulada explícita de reembolso | Unitário/contrato | Aprovado localmente | `payment-gateway.service.spec.ts` |
