# TASK-016 — Modelagem e persistência de sessões e proteção contra abuso

- **Feature:** FEAT-003 — Autenticação, sessão e proteção contra abuso
- **Estado:** IN_PROGRESS
- **Data:** 2026-11-29
- **Requisitos relacionados:** seção 5 de `docs/02-functional-requirements.md`; `docs/07-data-model.md`; ADR-0008; ADR-0013; ADR-0014; ADR-0016; ADR-0018
- **Dependências:** PostgreSQL/Prisma (FEAT-002); cadastro e contas (TASK-010); derivação HMAC (TASK-013)

## Objetivo

Materializar no PostgreSQL a estrutura persistente necessária às sessões, tentativas de autenticação, progressão/cadência e alertas de segurança, integrando-a ao login e ao ciclo de vida das sessões da FEAT-003.

## Modelo técnico aprovado

### Session

- UUID interno e relação obrigatória com User.
- Hash SHA-256 do identificador opaco do cookie e hash SHA-256 do token CSRF associado à sessão. Valores originais não são persistidos.
- Criação, última atividade, expiração ociosa e expiração absoluta.
- Revogação e motivo conforme os eventos aprovados no ADR-0014.
- Índices para lookup por hash, sessões do usuário, expiração e revogação.
- Constraints para impedir expiração ociosa posterior à absoluta e estado inconsistente de revogação.
- Sessões expiradas/revogadas elegíveis à limpeza após 30 dias, sem restaurar sessões.

A rotação do identificador, proteção anti-reuso e transação de revogação imediata permanecem pendentes conforme ADR-0014. O schema não antecipa um protocolo de rotação ainda não aprovado.

### AuthAttemptState

- Uma linha por identidade ACCOUNT/IP, versão pública HMAC e digest HMAC-SHA-256.
- Unicidade composta por tipo + versão + digest.
- Nível de progressão, última falha, fim de penalidade, contador e instante da cadência de atraso.
- Nenhum e-mail/IP bruto é armazenado.
- A janela móvel de 15 minutos é calculada a partir dos eventos individuais; não se utiliza um contador agregado que perca a precisão da janela.

### AuthAttemptEvent

- Evento imutável de autenticação com resultado INVALID_CREDENTIALS ou SUCCESS, com UUID de correlação comum entre a identidade de conta e a identidade IP da mesma tentativa.
- Somente INVALID_CREDENTIALS participa da contagem móvel, progressão e alertas; SUCCESS é retido para rastreabilidade e não zera a progressão.
- Relação opcional com AuthAttemptState, instante e tipo de resultado.
- Unicidade por tentativa + estado evita duplicar o evento de uma identidade na mesma tentativa.
- `stateId` é uma referência UUID opaca sem FK: o estado pode ser limpo após 48 horas sem falha e sem penalidade ativa, enquanto os eventos permanecem por 90 dias.
- Eventos não armazenam senha, token, e-mail ou IP bruto.

### SessionAuditEvent

- Registra criação, renovação, logout, expiração, revogação e encerramento de outras sessões.
- Armazena usuário, ação, instante, motivo de revogação e quantidade agregada de sessões afetadas.
- Não armazena cookie, token, identificador bruto ou UUID interno de sessão.
- Retenção aprovada de 180 dias; limpeza agendada via BullMQ/Redis com execução horária e teste de integração aprovado.

### SecurityAlert

- Snapshot de identidade HMAC, tipo de limiar, prioridade, UUID do evento disparador, contagem e janela observada.
- 5 falhas em 5 minutos geram tipo STANDARD; 10 falhas em 15 minutos geram tipo HIGH, conforme ADR-0013.
- Idempotência por evento disparador + tipo de alerta.
- Sem FK para estado/evento, pois retenção de alerta (180 dias) excede retenção de estado (48h após inatividade) e evento (90 dias).
- Sem acknowledgement ou notificação externa nesta Task; consulta administrativa permanece conforme ADR-0013.

## Implementação

- [x] Adicionados enums e modelos Prisma para Session, AuthAttemptState, AuthAttemptEvent, SecurityAlert e AccountStatus.
- [x] Adicionada migration PostgreSQL `20261129220000_authentication_session_abuse_persistence`.
- [x] Constraints e índices para unicidade, integridade, lookup e retenção.
- [x] Atualizado `docs/07-data-model.md` com campos, relações, retenção e dependências HMAC.
- [x] Executar Prisma validate/generate na CI.
- [x] Aplicar migrations em PostgreSQL real e validar schema resultante na CI.
- [x] Criado teste de integração PostgreSQL para constraints, unicidade, referência histórica de estado e idempotência de alertas.
- [x] Executar testes de integração de constraints, relações, retenção, índices, progressão, concorrência conta/IP e reconciliação HMAC na CI (182 testes totais/29 arquivos).
- [x] Criado coordenador de transações com locks consultivos PostgreSQL por identidade HMAC, aquisição determinística e escopo transacional.
- [x] Integrado o coordenador ao serviço persistente de tentativas, progressão, alertas e migração sob demanda.
- [x] Criado SessionService para criação, validação/renovação, CSRF, logout e revogação de sessões.
- [x] Criados testes de integração para ciclo de vida de sessão, limite absoluto, proteção CSRF e auditoria transacional dos eventos de sessão.
- [x] Adicionado `SessionAuditEvent` e migration `20261129234500_session_lifecycle_audit`; eventos de sessão e revogações administrativas são gravados na mesma transação da operação.
- [x] Criado `AuthRetentionService` com exclusão transacional em lotes limitados, `FOR UPDATE SKIP LOCKED` e preservação de penalidades/sessões ativas.
- [x] Integrado ao worker BullMQ com scheduler estável de recorrência horária, execução inicial imediata, concorrência 1 e retry exponencial limitado.
- [x] Formatação, lint, typecheck, testes e build aprovados na CI `46338549342`.
- [x] Validar compatibilidade das migrations com PostgreSQL 17 e CI oficial `46338549342`.

## Fora do escopo desta Task

- Interface HTTP de autenticação e integração frontend (entregues na camada da FEAT-003; não fazem parte da persistência desta Task).
- Integração com futuras mudanças de credenciais e monitoramento operacional do worker em staging/produção. O worker BullMQ e o agendamento recorrente foram implementados; execução real em Redis de produção ainda não foi validada.
- Rotação do token de sessão e estratégia anti-reuso.
- Configuração por ambiente de Origins, CORS, nome de cabeçalho CSRF e endpoint de obtenção do token (materializados na TASK-017).
- Estados administrativos e revogação por bloqueio/desativação foram materializados; os endpoints de bloqueio/desbloqueio e auditoria administrativa foram entregues na TASK-017. O fluxo de desativação permanece fora desta entrega.
- Verificação real de e-mail ou recuperação real de senha; permanecem desativadas e simuladas.

## Cenários de validação

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Migration cria tabelas e enums sem alterar dados existentes | Integração PostgreSQL | APROVADO | CI `46338549342`; migrations aplicadas em PostgreSQL 17 |
| Hashes e digests exigem 64 caracteres hexadecimais | Integração PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts`; CI `46338549342` |
| Sessão respeita expiração ociosa/absoluta e consistência de revogação | Integração PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts`; CI `46338549342` |
| Unicidade de estado HMAC por tipo/versão/digest | Integração PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts`; CI `46338549342` |
| Evento sobrevive à limpeza do estado mantendo referência UUID opaca | Integração PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts`; CI `46338549342` |
| Idempotência de alerta por evento/tipo | Integração PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts`; CI `46338549342` |
| Reconciliação HMAC ativo/anterior concorrente entre dois pools independentes | Integração PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts`; CI #392 |
| Rollback transacional preserva estados/eventos/alertas quando a gravação posterior falha | Integração PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts`; CI #392 |
| Cancelamento da fila Argon2 libera lock/conexão sem iniciar operação | Unitário | APROVADO | `argon2-admission.service.spec.ts`; CI #392 |
| Conta bloqueada/deativada informa indisponibilidade somente após senha válida; senha inválida mantém resposta genérica | Unitário/HTTP PostgreSQL | APROVADO | `auth.service.spec.ts`, `authentication-http.integration.spec.ts` |
| Login abortado após hash válido não cria sessão; abort durante persistência revoga sessão recém-criada | Unitário | APROVADO | `auth.service.spec.ts`; CI #392 |
| Prisma schema valida e Client gera | Prisma | APROVADO | `46338549342` |
| Format, lint, typecheck, testes e build | Qualidade | APROVADO | CI #392 (`46338549342`); 182 testes/29 arquivos |

## Limitações e riscos

- O schema/migrations foram validados pela CI em PostgreSQL 17; execução local no ambiente do responsável ainda não foi feita.
- As migrations já foram aplicadas em PostgreSQL 17 na CI; a Task continua IN_PROGRESS pelas pendências operacionais abaixo.
- A migração HMAC deverá incluir os snapshots de SecurityAlert, além de estados e eventos, antes de remover uma chave anterior.
- O estado administrativo da conta está modelado e integrado ao login/sessões; endpoints administrativos e auditoria atômica foram implementados conforme autorização aprovada em RF-7.13. As migrations `20261129233000_account_admin_audit` e `20261129234500_session_lifecycle_audit` criam as trilhas administrativas e de ciclo de vida, respectivamente.
- A Task não habilita qualquer fluxo de autenticação em produção.

## Arquivos

- `apps/api/prisma/schema.prisma`
- `apps/api/src/auth/auth-retention.service.ts`
- `apps/api/src/auth/auth-retention.service.spec.ts`
- `apps/api/src/worker/auth-retention.worker.ts`
- `apps/api/src/worker/auth-retention.worker.integration.spec.ts`
- `apps/api/src/worker/main.ts`
- `apps/api/src/auth/authentication-persistence.integration.spec.ts`
- `apps/api/prisma/migrations/20261129220000_authentication_session_abuse_persistence/migration.sql`, `apps/api/prisma/migrations/20261129230000_account_access_status/migration.sql`, `apps/api/prisma/migrations/20261129233000_account_admin_audit/migration.sql`, `apps/api/prisma/migrations/20261129234500_session_lifecycle_audit/migration.sql` e `apps/api/prisma/migrations/20261129240000_security_alert_query_index/migration.sql`
- `docs/07-data-model.md`
- `docs/implementation/TASK-016-authentication-session-abuse-persistence.md`
- `docs/implementation/FEAT-003-authentication-and-progressive-throttling.md`


## Progresso — coordenação transacional — 2026-11-29

Foi criado `AuthAttemptTransactionService`, que recebe identificadores HMAC versionados de conta/IP, deriva chaves de advisory lock com domínio separado, remove duplicatas e adquire os locks em ordem numérica determinística dentro de `PrismaService.$transaction`. O PostgreSQL libera os locks automaticamente no commit/rollback. Se a aquisição falhar, a operação de domínio não é executada e a transação falha fechada.

Foram adicionados testes unitários para ordenação independente da ordem de entrada, deduplicação, separação por tipo/versão, validação de digest, execução somente após aquisição e falha fechada. O serviço foi registrado no módulo NestJS.

**Validação atual:** testes PostgreSQL de concorrência entre pools independentes para falhas conta/IP passaram. A migração HMAC sob demanda e reconciliação ativo/anterior também passaram concorrentemente entre dois pools, preservando estados, eventos e alertas. Os testes explícitos de rollback/falha passaram na CI #392; rotação operacional coordenada está BLOQUEADA até existir staging multi-instância e secret store disponíveis.


## Progresso — persistência das tentativas — 2026-11-29

Foi criado `AuthAttemptStateService`, registrado e exportado no módulo NestJS. O serviço exige exatamente uma identidade de conta e uma de IP, adquire os locks ativos/anteriores em ordem determinística e executa cada gravação na mesma transação PostgreSQL.

Para cada identidade, o serviço:
- localiza estado pela versão ativa/anterior e migra ou reconcilia registros para a versão ativa;
- preserva eventos individuais, removendo somente duplicatas da mesma tentativa/estado durante reconciliação;
- reconcilia snapshots HMAC de alertas sem duplicar alertas do mesmo evento/tipo;
- registra falhas inválidas e calcula janelas móveis de 15 minutos;
- aplica os limiares e durações aprovados, sem estender penalidade ativa;
- registra alertas de 5/5 min e 10/15 min independentemente da progressão;
- mantém cadência de atraso separada e retorna o maior atraso entre conta/IP, limitado a 2 segundos.

Os cenários de integração PostgreSQL cobrem o primeiro limiar, todos os limiares/durações aprovados (5/7/10/12/15 e ciclos 15/120), reset após 24 horas, reset da cadência de atraso após 15 minutos sem alterar penalidade, não extensão da penalidade, atraso progressivo, penalidades simultâneas conta/IP com aplicação do maior atraso, alertas 5/5 e 10/15, cinco falhas concorrentes serializadas por advisory lock e reconciliação HMAC ativo/anterior preservando eventos e alertas. Também há cenários de sessão, CSRF, expiração absoluta, logout, encerramento de outras sessões e bloqueio/desbloqueio administrativo.

**Validação atual:** testes de limiares, reset 24h, não extensão, atraso progressivo, alertas e concorrência conta/IP passaram na CI. Migração HMAC ativo/anterior entre pools e rollback transacional após falha também passaram na CI #392. A rotação operacional coordenada continua pendente. A auditoria de sessões/admin e a retenção BullMQ/Redis estão implementadas e testadas.


## Progresso — ciclo de vida de sessões — 2026-11-29

Foi criado e registrado/exportado o `SessionService`. Ele gera identificadores opacos aleatórios para cookie e CSRF, persiste somente hashes SHA-256, cria sessões com 30 minutos de inatividade e 24 horas absolutas, valida e renova a expiração ociosa sem ultrapassar o limite absoluto, verifica CSRF em tempo constante, invalida a sessão atual no logout, encerra outras sessões preservando a atual e permite revogação em lote por evento de segurança.

Foram adicionados cenários de integração PostgreSQL para criação e hashes, CSRF correto/incorreto, renovação de inatividade, encerramento de outras sessões, logout e limite absoluto com revogação por expiração.

**Validação atual:** testes de ciclo de vida, CSRF, expiração absoluta, logout, encerramento de outras sessões, auditoria transacional e retenção passaram na CI. Rotação/anti-reuso e invalidação após futuras mudanças de credenciais permanecem pendentes; limpeza agendada está implementada.

## Integração HTTP — 2026-11-29

Os endpoints de autenticação da FEAT-003 usam `SessionService` para criar, validar, renovar, revogar e encerrar sessões. `AuthAttemptStateService` é chamado pelo `AuthService` para persistir tentativas inválidas e sucessos, com HMAC versionado de conta/IP e locks transacionais. A implementação e os testes unitários/HTTP/PostgreSQL foram executados e aprovados na CI #392 (`46338549342`; 182 testes em 29 arquivos).
