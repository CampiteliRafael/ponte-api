# ADR-0014 — Invalidação e gerenciamento de sessões

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

A autenticação utiliza sessões persistidas no PostgreSQL, identificadas por cookie protegido e validadas pelo NestJS. Além dos prazos de expiração já definidos, é necessário estabelecer quando uma sessão isolada ou todas as sessões de uma conta devem ser invalidadas após ações do usuário e eventos administrativos.

## Alternativas consideradas

- Invalidar sessões somente no logout ou quando expirarem.
- Invalidar sessões conforme eventos relevantes de segurança e permitir encerramento manual das demais sessões.
- Invalidar indiscriminadamente todas as sessões em qualquer alteração de perfil.

## Decisão

Adotar invalidação explícita e centralizada pelo backend NestJS, conforme as regras:

| Evento | Comportamento |
|---|---|
| Logout normal | Invalidar somente a sessão utilizada. |
| Alteração autenticada de senha | Invalidar todas as sessões existentes, inclusive a atual; exigir novo login. |
| Recuperação/redefinição de senha concluída | Invalidar todas as sessões existentes; exigir novo login. |
| Alteração de e-mail confirmada | Invalidar todas as sessões existentes; exigir novo login com o endereço atualizado. |
| Bloqueio administrativo da conta | Invalidar todas as sessões e impedir novas autenticações enquanto o bloqueio estiver ativo. |
| Desativação/encerramento da conta | Invalidar todas as sessões e impedir novos acessos conforme o processo de encerramento de conta e as obrigações pendentes. |
| Desbloqueio administrativo | Permitir nova autenticação; sessões invalidadas não serão restauradas. |
| Expiração por inatividade ou limite absoluto | Invalidar a sessão expirada. |
| Penalidade automática progressiva por tentativas inválidas (ADR-0013) | Não invalida sessões existentes nem rejeita antecipadamente credenciais corretas. Durante a penalidade, o backend continua verificando credenciais; autenticação válida é permitida se não houver outra restrição independente. Falhas adicionais não prolongam a penalidade ativa. |
| Desativação do perfil público de prestador | Não invalidar a sessão da conta; aplicar somente as restrições funcionais já previstas para o perfil inativo. |

O usuário também poderá encerrar todas as outras sessões de sua conta manualmente, preservando a sessão que está realizando a operação. Não será exigido um painel completo de dispositivos no MVP.

Após autenticação bem-sucedida, o identificador de sessão deverá ser novo, sem reutilizar identificadores anteriores. A validação e a revogação das sessões serão aplicadas no backend; a interface não será fonte de autoridade.

Permanecem válidos os prazos aprovados: 30 minutos de inatividade e duração máxima absoluta de 24 horas desde a criação da sessão.

## Consequências

### Benefícios
- Reduz a possibilidade de sessões antigas permanecerem válidas após mudanças importantes nas credenciais ou no estado da conta.
- Permite ao usuário encerrar sessões remotas sem exigir gerenciamento complexo de dispositivos.
- Mantém a revogação e a autorização sob responsabilidade do NestJS.

### Detalhes técnicos pendentes
- Estratégia de revogação transacional e propagação imediata da invalidação.
- Modelagem e endpoint para encerrar as outras sessões.
- Estratégia de rotação do identificador e proteção contra reutilização.
- Política operacional de limpeza de sessões expiradas e revogadas.
- Auditoria dos eventos de criação, renovação, revogação e encerramento de sessões.

Esses detalhes deverão ser definidos na implementação, preservando os comportamentos aprovados neste ADR.

## Revisão

Revisar esta decisão se requisitos de segurança, evidências de implementação ou necessidades operacionais demonstrarem que a política não protege adequadamente as contas.

## Complemento aprovado — 2026-11-28

Os parâmetros do cookie que acompanham esta política foram definidos:

- `HttpOnly` habilitado.
- `SameSite=Lax`.
- `Path=/`.
- Sem atributo `Domain`.
- `Secure` habilitado em produção/HTTPS e desabilitado somente no desenvolvimento local por HTTP.
- Inatividade máxima de 30 minutos e duração absoluta máxima de 24 horas.

A política de invalidação por evento, o encerramento das outras sessões preservando a atual e a exigência de novo identificador após autenticação permanecem conforme a decisão principal desta ADR.

Continuam pendentes somente os detalhes técnicos de revogação transacional/imediata, endpoint de encerramento das outras sessões, rotação/anti-reuso e limpeza de registros. Nenhum desses detalhes altera a política de negócio ou amplia o escopo funcional aprovado.


## Complemento aprovado — 2026-11-29

A penalidade automática progressiva descrita no ADR-0013 não é um bloqueio absoluto de autenticação. Uma tentativa com credenciais válidas poderá criar uma nova sessão mesmo enquanto houver penalidade automática associada à conta ou ao IP, desde que a conta não esteja sujeita a bloqueio administrativo, desativação ou outra restrição independente.

A penalidade automática:
- não revoga sessões já existentes;
- não impede, por si só, autenticação com credenciais corretas;
- não altera a regra de bloqueio administrativo por suspeita de comprometimento, que invalida todas as sessões e impede novas autenticações;
- não reinicia a progressão após login bem-sucedido: o reinício ocorre somente após 24 horas sem novas falhas, conforme ADR-0013.

O complemento esclarece a distinção entre penalidade automática de tentativas inválidas e bloqueio administrativo; não modifica os demais eventos de invalidação de sessão.


## Complemento técnico aprovado — 2026-11-29 (retenção de sessões)

- Sessões expiradas ou revogadas serão mantidas por 30 dias após o instante de expiração/revogação e então elegíveis à limpeza.
- A limpeza será agendada, em lotes limitados, sem interferir na validação ou revogação de sessões ativas.
- A falha da rotina de limpeza não poderá restaurar nem revalidar sessões revogadas.
- A auditoria de segurança relacionada à criação, renovação, revogação e encerramento de sessões terá retenção de 180 dias, sem registrar identificadores de sessão brutos ou cookies.
- A implementação técnica da revogação transacional/imediata, endpoint de encerramento das outras sessões e proteção anti-reuso continua pendente; esta definição de retenção não substitui esses requisitos.

Os períodos foram aprovados; não constituem evidência de implementação.


## Registro de implementação da persistência — TASK-016

O schema Prisma e a migration `20261129220000_authentication_session_abuse_persistence` materializam a tabela `sessions` com hash do identificador do cookie, hash do token CSRF, timestamps de atividade/expiração e motivo de revogação. A relação com User é restrita; constraints garantem a ordem dos prazos e a consistência entre instante e motivo de revogação. O `SessionService`, endpoints HTTP e encerramento das demais sessões foram implementados na branch; testes de integração e aplicação das migrations em PostgreSQL ainda pendentes. Rotação do identificador e anti-reuso permanecem não implementados.


## Registro de implementação parcial — TASK-016 — 2026-11-29

O `SessionService` foi criado na branch FEAT-003 para criação de sessões persistidas com hashes de cookie/CSRF, validação com renovação de inatividade limitada pelo prazo absoluto, verificação CSRF em tempo constante, logout, revogação em lote e encerramento das demais sessões preservando a atual. Testes de integração PostgreSQL foram adicionados, mas ainda não executados.

A integração HTTP e a auditoria de ciclo de vida estão implementadas na branch, mas os testes e a validação em PostgreSQL real continuam pendentes. Rotação/anti-reuso e limpeza agendada permanecem não implementadas. Este registro não marca a política de sessões como funcionalmente concluída.

## Estado da implementação HTTP — 2026-11-29

O endpoint `POST /api/v1/auth/sessions/close-others` foi implementado e exige sessão ativa e CSRF vinculado à sessão. `POST /api/v1/auth/logout` revoga a sessão atual. A validação/renovação de sessão é utilizada por `GET /api/v1/auth/me`. A integração de invalidação em eventos de mudança de senha/e-mail permanece pendente. Os endpoints `POST /api/v1/admin/accounts/:userId/block` e `/unblock` aplicam autorização ADMIN/SUPER_ADMIN a contas CLIENT/PROVIDER, exigem justificativa e persistem auditoria na mesma transação da mudança de estado e revogação das sessões. A tabela `SessionAuditEvent` registra criação, renovação, expiração, logout, revogação e encerramento de outras sessões, sem cookie, token ou identificador bruto de sessão. A limpeza agendada de auditoria, rotação/anti-reuso de sessão e testes executados continuam pendentes.


## Complemento aprovado — 2026-11-29 (estados administrativos da conta)

A entidade User deverá persistir um estado administrativo:

- `ACTIVE`: estado inicial de toda conta nova; permite autenticação e sessões.
- `ADMIN_BLOCKED`: bloqueio administrativo; impede autenticação e invalida todas as sessões.
- `DEACTIVATED`: conta desativada/encerrada; impede autenticação e invalida todas as sessões.

Transições permitidas nesta entrega:

- `ACTIVE -> ADMIN_BLOCKED`.
- `ADMIN_BLOCKED -> ACTIVE` por desbloqueio autorizado; sessões antigas permanecem revogadas.
- `DEACTIVATED` é terminal nesta entrega; não há reativação nem endpoint de desativação nesta TASK-017. A transição para esse estado dependerá do fluxo de encerramento de conta, que exige especificação e aprovação próprias.

A penalidade automática do ADR-0013 não altera o estado administrativo e não substitui bloqueio/desativação. O backend verifica o estado antes de criar sessão. A criação, validação de sessão e transição de estado são serializadas por lock transacional da linha User, evitando que uma sessão seja criada ou validada após o bloqueio/desativação ter sido confirmado.

Os papéis autorizados, justificativa obrigatória e auditoria das operações foram definidos no complemento aprovado de 2026-11-29 e implementados na TASK-017.


## Complemento aprovado — 2026-11-29 (autorização e auditoria de bloqueio administrativo)

- Somente contas ativas com papel `ADMIN` ou `SUPER_ADMIN` podem bloquear/desbloquear contas `CLIENT` e `PROVIDER`. Estes endpoints não realizam desativação/encerramento de conta.
- Contas administrativas não podem ser alvo dos endpoints de bloqueio/desbloqueio nesta entrega.
- Cada bloqueio/desbloqueio exige justificativa obrigatória, aparada, de 1 a 1000 caracteres.
- O bloqueio não expira automaticamente; permanece até desbloqueio explícito.
- O desbloqueio só é permitido a partir de `ADMIN_BLOCKED`; contas `DEACTIVATED` não podem ser reativadas nesta entrega.
- Atualização do estado, revogação de todas as sessões e registro de auditoria são atômicos na mesma transação. O desbloqueio não restaura sessões anteriores.
- A auditoria registra ator, alvo, ação, justificativa e data/hora; retenção aprovada de 180 dias. Não registra cookies, tokens, senha, e-mail ou IP bruto.
- O bloqueio não altera nem exclui solicitações, propostas, contratações, pagamentos, ocorrências ou obrigações existentes.
- A revisão/contestação de bloqueios não integra esta entrega.

Essas regras não definem o procedimento de provisionamento de contas administrativas nem autorizam cadastro público de ADMIN/SUPER_ADMIN.


## Atualização de implementação — 2026-11-30

Os detalhes técnicos de bloqueio/desbloqueio foram implementados na TASK-017. A integração HTTP/PostgreSQL aprovada na CI #392 cobre ADMIN/SUPER_ADMIN, CLIENT/PROVIDER, justificativa, auditoria transacional, revogação de sessões, login negado durante bloqueio, desbloqueio sem restaurar sessões e rejeição de contas administrativas como alvo. A branch `fix/FEAT-003-remaining-validation-post-merge` acrescentou cobertura para ator CLIENT sem permissão e transições repetidas; os cenários passaram na CI #463 (`46341506887`).

Continuam pendentes a estratégia de rotação/anti-reuso de sessão e a integração de invalidação após futuras mudanças de senha/e-mail. Não implementar esses comportamentos adicionais até a confirmação explícita do responsável quanto ao escopo técnico e aos critérios de aceite, preservando esta ADR como decisão funcional.
