# FEAT-003 — Autenticação, sessão e proteção contra abuso

- **Estado:** IN_PROGRESS
- **Data:** 2026-11-29
- **Requisitos/regras:** seção 5 de [Requisitos Funcionais](../02-functional-requirements.md); ADR-0008; ADR-0012; ADR-0013; ADR-0014; ADR-0016; ADR-0017; ADR-0018
- **Tasks:** [TASK-009 — Serviço de hash de senhas Argon2id](./TASK-009-password-hashing-argon2id.md) — DONE; [TASK-010 — Persistência de contas e perfis de usuário](./TASK-010-user-profile-persistence.md) — DONE; [TASK-011 — Ciclo de vida do token de verificação de e-mail](./TASK-011-email-verification-token-lifecycle.md) — DONE; [TASK-012 — Admissão global de verificações Argon2id](./TASK-012-global-argon2-admission.md) — DONE; [TASK-013 — Derivação HMAC versionada para identificadores de autenticação](./TASK-013-versioned-auth-hmac-identifiers.md) — IN_PROGRESS; [TASK-014 — Capacidade limitada para atraso progressivo de respostas de login](./TASK-014-bounded-progressive-login-response-delay.md) — IN_PROGRESS; [TASK-015 — Resolução segura do IP do cliente atrás de proxies confiáveis](./TASK-015-trusted-proxy-client-ip-resolution.md) — IN_PROGRESS; [TASK-016 — Modelagem e persistência de sessões e proteção contra abuso](./TASK-016-authentication-session-abuse-persistence.md) — IN_PROGRESS; [TASK-017 — Jornadas HTTP e interface de autenticação](./TASK-017-authentication-http-and-web-flows.md) — IN_PROGRESS
- **Dependências:** fundação de persistência PostgreSQL/Prisma (FEAT-002); implementação e validação dos parâmetros de segurança aprovados

## Objetivo e escopo

Implementar cadastro, autenticação por e-mail e senha, sessões persistidas, autorização e proteção contra abuso. Verificação de e-mail e recuperação de senha ficam desativadas e somente simuladas nesta entrega: sem envio, links/tokens disponibilizados ou alteração real do estado da conta/senha.

A Feature partiu da TASK-009 (Argon2id), integrada à `main`. Na branch FEAT-003 foram implementados persistência de tentativas/alertas, sessões auditadas, cadastro/login/logout, Origin/CSRF, BFF Next.js, interface web, estados administrativos, consulta de alertas e limpeza recorrente BullMQ/Redis. A CI `46338549342` (run #392) passou: migrations PostgreSQL, Prisma generate, format, lint, typecheck, 182 testes em 29 arquivos, build e 3 jornadas E2E em Chromium. A reconciliação HMAC concorrente entre pools e o rollback transacional também foram validados com PostgreSQL real. A Feature permanece IN_PROGRESS por validações de carga, rotação operacional HMAC e proxy/ingress real.

## Implementação em andamento

A TASK-012 foi concluída e integrada à `main` pelas PRs #14–#19. O gate global usa locks consultivos de sessão PostgreSQL para quatro slots de execução e oito slots de espera, com espera máxima de dois segundos e comportamento fail-closed. Requisições desconectadas são canceladas enquanto aguardam admissão, liberando o lock de fila; Argon2 nativo já iniciado não pode ser interrompido. A PR #18 validou concorrência entre quatro instâncias/pools independentes, ocupação dos oito slots, rejeição da 13ª requisição e timeout; CI #185 passou com 40 testes em 11 arquivos. A PR #19 ampliou a regressão para falhas de conexão/consulta e liberação de locks; CI #189 passou. A CI da main #190, no SHA `6594e29e48325501f59d6a28538afe3bd983ecf0`, também passou. O responsável confirmou `pnpm check` local aprovado após atualizar o projeto. Teste de carga e calibração no runtime oficial permanecem pendentes antes de produção. Desde o marco da TASK-012, a branch passou a incluir jornadas HTTP de cadastro/login/sessão/logout, proteção progressiva, BFF e bloqueio administrativo; a CI `46338549342` aprovou 182 testes em 29 arquivos, incluindo PostgreSQL e Redis.

## Decisões aprovadas relevantes

- Autenticação por e-mail e senha; hash de senha Argon2id no backend.
- Sessão persistida no PostgreSQL, cookie HttpOnly, SameSite=Lax, Path=/, sem Domain; Secure em HTTPS/produção.
- Sessão com 30 minutos de inatividade e duração absoluta de 24 horas.
- Bloqueio administrativo impede autenticação e revoga todas as sessões, conforme ADR-0014.
- Penalidade automática progressiva por falhas inválidas conforme ADR-0013:
  - contadores independentes por chave de conta e IP, avaliados em conjunto;
  - janela móvel de 15 minutos;
  - limiares/durações: 5/1 min, 7/5 min, 10/15 min, 12/30 min, 15/60 min e, nos ciclos seguintes, 15/120 min;
  - progressão reinicia após 24 horas sem falhas; login bem-sucedido não reinicia;
  - falhas durante penalidade não prolongam nem avançam a penalidade ativa;
  - alternativa B: credenciais corretas continuam elegíveis à autenticação durante penalidade automática, desde que não exista restrição independente.
- Alertas de 5 falhas em 5 minutos e 10 falhas em 15 minutos permanecem separados dos limiares de penalidade.
- A proposta do ADR-0016 prevê atraso progressivo somente após confirmar senha inválida durante penalidade automática; credenciais válidas não recebem esse atraso. O estado de cadência é independente da progressão de penalidade do ADR-0013 e não altera seu prazo.
- Os parâmetros foram aprovados em 2026-11-29. A TASK-014 implementa espera assíncrona limitada, cancelamento e integração ao login; testes unitários e de integração passaram na CI `46338549342`. A calibração de carga permanece pré-produção.

## Critérios de aceite

- [x] Cadastro, login e logout implementados e validados por testes HTTP/PostgreSQL.
- [x] Contas com `emailVerifiedAt = null` autenticam e utilizam normalmente as funcionalidades autorizadas ao seu papel, sem gate de verificação de e-mail.
- [x] Verificação de e-mail e recuperação de senha permanecem como simulações desativadas, sem emissão/disponibilização de tokens/links, mensagens ou alteração de estado real.
- [x] Nenhuma rota, guard, policy ou serviço exige e-mail verificado para login ou uso normal da plataforma; cobertura HTTP/PostgreSQL aprovada.
- [x] Senhas protegidas por Argon2id com parâmetros revisados e documentados (TASK-009/ADR-0012).
- [x] Sessões persistidas, protegidas por cookies/CSRF, expiradas, revogadas e auditadas conforme ADR-0014; integração PostgreSQL/HTTP aprovada.
- [x] Estados administrativos ACTIVE/ADMIN_BLOCKED/DEACTIVATED impedem autenticação indevida e revogam sessões; endpoints de bloqueio/desbloqueio e auditoria transacional implementados conforme RF-7.13.
- [x] Modelos Session, AuthAttemptState, AuthAttemptEvent e SecurityAlert aplicados por migrations e validados em PostgreSQL real na CI.
- [x] Autorização aplicada no backend às rotas autenticadas e administrativas entregues; testes de papéis, sessões e CSRF aprovados.
- [x] Progressão por conta e IP implementada com atualização atômica e persistência PostgreSQL; limiares, reset 24h e concorrência passaram.
- [x] Credenciais corretas autenticam durante penalidade automática, salvo restrição independente; integração aprovada.
- [x] Falhas durante penalidade não prolongam o prazo ativo; reset ocorre somente após 24h sem falhas; cobertura PostgreSQL aprovada.
- [x] Controles de admissão/concorrência protegem o custo Argon2id sem contradizer a alternativa B (TASK-012 validada na main; teste de carga pendente).
- [x] Atraso progressivo é aplicado somente a credenciais inválidas confirmadas durante penalidade automática, sem atrasar credenciais válidas; testes unitários/integração aprovados.
- [x] O atraso é assíncrono, limitado e não permite acúmulo ilimitado de requisições/respostas pendentes (32 por instância, sem fila, timeout 3s e 503).
- [x] O estado de cadência reinicia após 15 min sem falhas durante penalidade sem alterar nível ou prazo do ADR-0013; teste PostgreSQL dedicado aprovado.
- [x] Respostas genéricas não permitem enumeração de contas ou identificação da chave penalizada; testes unitários e HTTP aprovados.
- [x] Alertas são persistidos e consultáveis separadamente das penalidades por endpoint paginado ADMIN/SUPER_ADMIN, sem digest HMAC; integração Redis/PostgreSQL/HTTP aprovada.
- [x] Nenhum endpoint de verificação/recuperação ativo; a interface identifica as operações como simulações desativadas.
- [x] Testes unitários, integração PostgreSQL/Redis, concorrência, segurança e jornadas HTTP executados: 182 testes aprovados em 29 arquivos.
- [x] Documentação e registros de implementação atualizados com evidências da CI `46338549342`.

## Pendências técnicas e riscos antes da implementação

- Validar sob carga o limite de 32 respostas pendentes e o cancelamento/desconexão do atraso progressivo; unitários e integração HTTP já passaram, mas a carga representativa continua pendente.
- Validar em testes de carga os limites aprovados de 4 verificações Argon2id simultâneas, fila de admissão de 8 requisições e espera máxima de 2 segundos; avaliar impacto em credenciais válidas.
- Validar o comportamento integrado dos controles de admissão e concorrência, preservando a alternativa B e os limites iniciais aprovados.
- Executar E2E em topologia real com proxy/ingress confiável e validar `BFF_TRUSTED_INGRESS=true`; normalização IPv4/IPv6, cadeia confiável e spoofing estão cobertos por testes unitários.
- O serviço `AuthRetentionService` está conectado ao worker BullMQ, com scheduler horário idempotente, execução inicial imediata, retry exponencial, logs agregados sem PII e integração Redis/PostgreSQL aprovada na CI `46338549342`.
- [x] Implementar e testar a migração HMAC atômica/concorrente entre dois pools independentes, incluindo preservação/reconciliação de estados, eventos e alertas.
- [x] Comprovar rollback transacional quando uma gravação de evento falha durante a reconciliação; estados, eventos e alertas permanecem inalterados (CI #392).
- [ ] Validar rotação operacional coordenada e comprovar ausência de registros dependentes antes de remover a chave anterior (ADR-0018).
- O comportamento fail-closed em indisponibilidade do PostgreSQL foi aprovado; definir e testar timeouts/latência e limpeza dos estados antigos.
- Os limites de verificação de e-mail e recuperação de senha (3/h por conta e 10/h por IP) ficam sem endpoints consumidores enquanto os fluxos permanecerem desativados. Não criar rotas de solicitação/reenvio nesta Feature; a ativação futura exigirá aprovação.
- A modelagem física e migrations de Session, AuthAttemptState, AuthAttemptEvent, SecurityAlert, auditorias e status de conta foram validadas com Prisma e PostgreSQL real na CI.
- Concluir rotação operacional coordenada e comprovar que não restam registros dependentes da chave anterior antes da remoção.
- Auditoria de sessões e de bloqueio/desbloqueio está implementada e testada sem credenciais/identificadores brutos; monitoramento operacional em staging/produção permanece pendente.
- Avaliar falsos positivos e risco de DoS contra contas e redes compartilhadas.

## Cenários de validação integrada

| Cenário | Requisito | Tipo | Resultado | Evidência |
|---|---|---|---|---|
| Progressão em cada limiar e duração (5/7/10/12/15 e ciclos 15/120) | ADR-0013 | Integração/PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts`; CI `46338549342` |
| Reinício após 24h sem falhas; login bem-sucedido não reinicia | ADR-0013 | Unitário/Integração | APROVADO | `authentication-persistence.integration.spec.ts` |
| Senha correta durante penalidade automática | ADR-0013 alternativa B | Integração HTTP/PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts`; `authentication-http.integration.spec.ts` |
| Falhas durante penalidade não estendem prazo | ADR-0013 | Unitário/Integração | APROVADO | `authentication-persistence.integration.spec.ts` |
| Senha inválida durante penalidade recebe atraso progressivo; senha válida não recebe atraso | ADR-0016 | Integração HTTP/PostgreSQL | APROVADO | `auth.service.spec.ts`; `authentication-persistence.integration.spec.ts` |
| Capacidade de 32 respostas, sem fila, com cancelamento | ADR-0016 | Unitário | APROVADO; carga pendente | `progressive-login-delay.service.spec.ts`; CI `46338549342` |
| Atraso não bloqueia event loop nem acumula respostas pendentes sem limite | ADR-0016 | Unitário/Integração | APROVADO; benchmark de carga pendente | `progressive-login-delay.service.spec.ts` |
| Cadência do atraso não altera níveis ou prazo da penalidade; reset após 15 min | ADR-0013/0016 | Integração/PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts` |
| Conta e IP penalizados simultaneamente; maior penalidade/atraso prevalece | ADR-0013/0016 | Integração/PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts` |
| Todos os limiares/durações e reset após 24h | ADR-0013 | Integração/PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts` |
| Concorrência não ultrapassa limiares | ADR-0013 | Integração PostgreSQL entre pools | APROVADO para contadores e reconciliação HMAC entre pools | `authentication-persistence.integration.spec.ts` |
| IPv4/IPv6 e proxy não confiável/confiável | ADR-0013 | Unitário/HTTP | APROVADO | `auth-identifier.service.spec.ts`; `client-ip.middleware.spec.ts`; `client-ip.spec.ts` |
| Respostas não permitem enumeração | ADR-0008/0013 | Unitário/Integração HTTP | APROVADO | `auth.service.spec.ts`; `authentication-http.integration.spec.ts` |
| Bloqueio/desativação impede login e revoga sessões; desbloqueio não restaura sessões antigas | ADR-0014 | Integração/PostgreSQL/HTTP | APROVADO para bloqueio/desbloqueio e transições internas | `account-status.service.ts`; `session.service.ts`; `authentication-persistence.integration.spec.ts`; `authentication-http.integration.spec.ts` |
| Alertas separados dos bloqueios e consulta administrativa paginada sem digest | ADR-0013 | Integração Redis/PostgreSQL/HTTP | APROVADO | `security-alert.controller.spec.ts`; `authentication-http.integration.spec.ts`; CI `46338549342` |

## Verificações da Feature

- [ ] Tasks concluídas, quando criadas (algumas ainda IN_PROGRESS por validações pré-produção).
- [x] Critérios de aceite cobertos pela implementação integrada e CI; ressalvas listadas abaixo.
- [x] Testes unitários, integração PostgreSQL/Redis, concorrência, segurança e jornadas HTTP executados.
- [x] Documentação revisada e atualizada.
- [x] Limitações, riscos e itens pendentes registrados.

## Evidências e pendências

- Especificação documental consolidada em 2026-11-29.
- A CI #392 (`46338549342`) passou: migrations PostgreSQL, Prisma generate, format, lint, typecheck, 182 testes em 29 arquivos, build e 3 jornadas E2E Chromium. A suíte inclui PostgreSQL e Redis reais, testes HTTP, concorrência e worker BullMQ.
- ADR-0016 aprovada (`Accepted`) após definição da capacidade de respostas em espera, timeout, saturação, cancelamento e liberação de recursos.
- Decisões técnicas aprovadas em 2026-11-29: atraso 250/500/1.000/2.000 ms (teto 2.000 ms), reinício da cadência após 15 minutos sem falhas, maior atraso entre conta/IP, capacidade de 32 respostas em atraso por instância e timeout de 3 segundos, Argon2id com concorrência 4, fila 8 e espera máxima 2 segundos, normalização IPv4/IPv6, proxy confiável, HMAC-SHA-256, retenção/limpeza e limites próprios de verificação/recuperação. Nesta branch também foram implementados e validados a persistência/migração HMAC sob demanda, progressão e alertas, cadastro/login/sessão, BFF, estados administrativos e limpeza BullMQ/Redis. Rollback/falha da migração HMAC foi aprovado na CI #392. Permanecem bloqueados calibração de carga e E2E com proxy/ingress real.


## Progresso da implementação — 2026-11-29

- TASK-009 implementou o serviço Argon2id, a configuração centralizada e 9 testes unitários.
- CI #116 da PR e CI #121 da main passaram. A execução final da main, no commit `874ccb2d4c45e0317fb11a67524d4d998966d3b7`, validou instalação frozen, Prisma Client, formatação, lint, typecheck, 15 testes em 5 arquivos e build. [Execução](https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46277832280).
- A validação documental e a CI #118 também passaram; a PR #6 aguarda integração.
- No marco inicial da TASK-009, cadastro/login, usuários, sessões, penalidade progressiva, atraso, alertas e endpoints permaneciam fora da Task. A implementação integrada foi adicionada posteriormente na TASK-017 e nas Tasks de persistência.


## Próxima Task — TASK-010

A TASK-010 materializa User, ClientProfile e ProviderProfile no PostgreSQL e implementa criação transacional de contas/perfis, sem endpoints HTTP, sessões, tokens ou estados de bloqueio. A normalização técnica do e-mail e os limites do escopo estão registrados no próprio documento da Task.


## Progresso — TASK-010 concluída

A TASK-010 foi integrada à `main` pelo commit `5c8b3ea3af4a315106c742da676058ef334eab70`; CI #131 da main aprovada. Persistência User/ClientProfile/ProviderProfile, migração PostgreSQL, criação transacional, normalização de e-mail e testes reais de integração estão concluídos. A FEAT-003 permanece `IN_PROGRESS`.


## Próxima Task — TASK-011

A TASK-011 implementa somente o primitivo interno de ciclo de vida do token, sem endpoints ou entrega. Por decisão posterior, verificação de e-mail permanece desativada e simulada; o primitivo não será chamado por jornadas reais nem disponibilizado ao usuário.


## Continuidade após TASK-012 — 2026-11-29

A validação unitária e a CI existentes passaram, e o responsável também confirmou aprovação de `pnpm check` no clone local após integrar as PRs #14–#17. A suíte de integração PostgreSQL validou os quatro slots globais, os oito slots de espera e o timeout de admissão de dois segundos usando pools independentes; as CIs #185/#189 das PRs e #190 da main passaram. A TASK-012 está DONE. O teste de carga oficial permanece uma condição pré-produção.

A TASK-015 adicionou o resolvedor de IP atrás de proxies confiáveis e o integrou como middleware HTTP global. O login propaga o sinal de desconexão à admissão Argon2; não cria sessão se o cliente desconectar durante verificação válida e revoga a sessão recém-criada se o abort ocorrer durante persistência de sucesso. A API lê `TRUSTED_PROXY_CIDRS`, valida CIDRs no startup e, por padrão, não confia em proxies. O middleware popula `request.clientIp`, aplica a cadeia da direita para a esquerda, limita 10 saltos/4 KiB e rejeita cabeçalhos inválidos. O BFF só encaminha X-Forwarded-For quando `BFF_TRUSTED_INGRESS=true`. A TASK-014 adicionou espera assíncrona com 32 respostas pendentes, sem fila, cancelamento por AbortSignal, timeout de 3 segundos e proteção contra corrida na inscrição do listener de abort. A TASK-013 fornece HMAC versionado e a TASK-016 consome candidatos ativo/anterior sob advisory locks. Os testes unitários, HTTP, PostgreSQL e Redis passaram na CI #392 (`46338549342`); migração HMAC concorrente entre pools e rollback transacional também passaram. Permanecem rotação operacional e teste de carga.


## Encerramento da TASK-012 — 2026-11-29

A TASK-012 está `DONE` após integração da PR #19 e aprovação da CI #189 da PR e #190 da main, além da confirmação do responsável de que `pnpm check` local passou. A evidência e a limitação pré-produção estão registradas no [check-in da TASK-012](./TASK-012-global-argon2-admission.md). O teste de carga continua pendente antes de produção.


## Decisões técnicas complementares aprovadas — 2026-11-29

As propostas abaixo foram aprovadas pelo responsável e incorporadas aos ADRs 0013, 0014, 0016 e 0018:

- Normalização IPv4/IPv6 canônica, conversão de IPv4 mapeado, rejeição de endereços ambíguos e confiança em proxies explicitamente configurados, com cadeia limitada a 10 endereços e cabeçalho de até 4 KiB.
- Atraso progressivo com capacidade máxima de 32 respostas em espera por instância, sem fila adicional, timeout de 3 segundos, saturação genérica HTTP 503 e cancelamento/liberação imediata.
- Retenção de estado de penalidade (48h sem falha e sem penalidade ativa), eventos de autenticação (90 dias), alertas (180 dias), sessões expiradas/revogadas (30 dias), tokens usados/expirados (7 dias) e auditoria (180 dias).
- Limites independentes para solicitação/reenvio de verificação de e-mail (3/h por conta e 10/h por IP) e recuperação de senha (3/h por conta e 10/h por IP).

**Estado atual:** os endpoints de autenticação, persistência de tentativas/alertas, atraso integrado ao login, resolução de IP, HMAC versionado, endpoints administrativos e worker de retenção foram implementados e validados pela CI #392. As 3 jornadas E2E de autenticação e os testes de reconciliação/rollback HMAC passaram. Permanecem pendentes rotação operacional, carga e E2E com proxy/ingress real.

## Pendências técnicas remanescentes

- Definir/validar timeouts e limites de latência do PostgreSQL nos fluxos obrigatórios.
- Prisma Client e migrations foram validados em PostgreSQL real na CI.
- Não implementar mecanismo local de disponibilização de links/tokens nem envio de e-mails. Verificação e recuperação são apenas simulações desativadas conforme decisão do responsável; qualquer ativação real depende de aprovação futura.
- `AUTH_ALLOWED_ORIGINS`, credencial interna, BFF same-origin, allowlist de rotas e forwarding condicional de IP foram implementados; a topologia real de proxy/ingress ainda precisa de smoke/E2E.
- Auditoria de sessões/admin e limpeza automática via BullMQ/Redis foram implementadas e testadas; monitoramento em staging/produção permanece pendente.
- Executar testes de carga e calibração do Argon2id/admissão em runtime representativo antes de produção.

Nenhuma pendência acima autoriza presumir comportamento não aprovado; decisões que alterem regras de negócio ou arquitetura devem ser submetidas ao responsável.


## Progresso — TASK-016: modelagem e persistência — 2026-11-29

A modelagem física foi aprovada e materializada na branch. O Prisma agora descreve Session, AuthAttemptState, AuthAttemptEvent e SecurityAlert; a migration `20261129220000_authentication_session_abuse_persistence` cria as tabelas, enums, índices, constraints e relações. A migration `20261129240000_security_alert_query_index` adiciona índice composto para paginação por prioridade/instante/ID. O modelo não persiste cookie/token CSRF original, e-mail ou IP bruto. Estados HMAC têm unicidade por tipo/versão/digest; eventos individuais sobrevivem à limpeza do estado por referência UUID opaca sem FK; alertas mantêm snapshot HMAC e retenção independente de 180 dias. Foi criada a suíte `apps/api/src/auth/authentication-persistence.integration.spec.ts` para validar constraints, unicidade, preservação de eventos e idempotência de alertas.

A TASK-016 permanece IN_PROGRESS: Prisma, migrations, testes PostgreSQL/Redis, format, lint, typecheck, 182 testes e build passaram na CI #392. A concorrência e o rollback da migração HMAC estão cobertos; permanecem rotação operacional, validação em staging/produção e demais critérios de sessão ainda pendentes.


## Progresso — coordenação de identidades — 2026-11-29

Criado e registrado no módulo NestJS o `AuthAttemptTransactionService`, com locks consultivos transacionais por identidade HMAC e aquisição em ordem numérica determinística. Testes unitários cobrem ordenação, deduplicação, isolamento por tipo/versão e falha fechada. O coordenador está integrado aos serviços de autenticação e migração HMAC sob demanda. A CI #392 aprovou concorrência PostgreSQL entre pools independentes para contadores conta/IP, reconciliação HMAC entre pools e rollback transacional. A rotação operacional continua pendente.


## Progresso — persistência de tentativas e proteção progressiva — 2026-11-29

Foi criado `AuthAttemptStateService`, registrado no módulo NestJS. O serviço grava eventos de falhas inválidas para as identidades HMAC de conta e IP dentro de uma transação protegida por advisory locks determinísticos. Implementa contagem móvel de 15 minutos, limiares e durações de progressão aprovados, reset após 24 horas sem falhas, não extensão de penalidades ativas, alertas separados e cálculo do maior atraso entre conta/IP.

A consulta também migra/reconcilia estado da versão HMAC anterior para a ativa sob locks que incluem ambas as versões, preservando eventos, progressão, prazo de penalidade, cadência e snapshots de alertas. Foram adicionados testes de integração PostgreSQL para limiar inicial, atraso pós-penalidade e concorrência de cinco falhas simultâneas no mesmo par conta/IP.

**Validação:** os testes de limiares, reset de 24h, não extensão de penalidade, atraso e concorrência conta/IP passaram na CI. O serviço está integrado ao login/Argon2id/atraso HTTP e registra eventos SUCCESS/INVALID_CREDENTIALS. A limpeza agendada BullMQ/Redis também passou; concorrência/rollback específicos da migração HMAC entre pools e rotação operacional continuam pendentes.

## Progresso — serviço de sessões — 2026-11-29

Foi criado `SessionService` para persistir sessões com hashes SHA-256 do cookie e token CSRF, validar/renovar inatividade até o limite absoluto de 24 horas, validar token CSRF em tempo constante, executar logout, revogação em lote e encerramento de outras sessões preservando a atual. Foram adicionados testes de integração PostgreSQL para ciclo de vida, CSRF, logout, encerramento de outras sessões e expiração absoluta.

**Validação:** os testes de ciclo de vida, CSRF, logout, encerramento de outras sessões, expiração absoluta, auditoria e retenção passaram na CI. Rotação/anti-reuso de sessão e invalidação após futuras mudanças de senha/e-mail continuam pendentes; os fluxos de alteração/reset estão desativados nesta entrega.

## Progresso — integração de autenticação HTTP e frontend — 2026-11-29

Foi implementada a primeira jornada HTTP de cadastro e autenticação na API NestJS, na mesma branch da FEAT-003:

- `POST /api/v1/auth/register`: cadastro público de CLIENT ou PROVIDER, validação dos campos/categorias/modalidades, conflito de e-mail duplicado e uso da persistência transacional existente. Papéis administrativos não podem ser criados publicamente. O cadastro não gera tokens nem envia e-mail; `emailVerifiedAt` permanece nulo.
- `GET /api/v1/auth/csrf`: emite token pré-autenticação ou preserva/renova token associado à sessão.
- `POST /api/v1/auth/login`: valida e-mail/senha com Argon2id e admissão global, persiste eventos SUCCESS/INVALID_CREDENTIALS e estados progressivos por conta/IP, aplica atraso somente após senha inválida durante penalidade, cria sessão persistida e define cookies.
- `GET /api/v1/auth/me`: valida e renova sessão ociosa e retorna dados públicos da conta autenticada.
- `POST /api/v1/auth/logout`: valida CSRF vinculado à sessão, revoga somente a sessão atual e limpa cookies.
- `POST /api/v1/auth/sessions/close-others`: valida a sessão/CSRF e encerra as outras sessões preservando a atual.

A API usa `AUTH_ALLOWED_ORIGINS` para allowlist de Origins exatos e middleware global que exige Origin permitido e correspondência do cookie `ponte_csrf` com `X-CSRF-Token` em POST/PUT/PATCH/DELETE. Rotas autenticadas também validam o hash CSRF persistido na sessão. O navegador acessa o BFF same-origin `/api/*`; o NestJS exige `X-Internal-Api-Key` e não habilita CORS para acesso direto do browser. Cookies: `ponte_session` HttpOnly e `ponte_csrf` legível pelo frontend, ambos SameSite=Lax, Path=/, sem Domain e Secure em produção/HTTPS.

O middleware de IP agora alimenta o login por `request.clientIp`; o serviço de atraso recebe cancelamento associado ao fechamento da resposta HTTP. O serviço de hash Argon2id passou a usar a mesma admissão global, incluindo operações de hash de cadastro e o caminho de equalização para contas inexistentes.

Foi criado `apps/web/src/lib/auth-client.ts` com chamadas de cadastro, login, sessão atual, logout e encerramento de outras sessões, executando o handshake CSRF e usando `credentials: include`. Foram adicionados testes unitários para serviço de autenticação, controller de cadastro, middleware Origin/CSRF, cliente web e teste PostgreSQL integrado de login com conta não verificada, registro de sucesso/falha e sessão.

**Validação atual:** format, lint, typecheck, 182 testes em 29 arquivos, build e 3 jornadas E2E Chromium passaram na CI #392 (`46338549342`). As integrações PostgreSQL também comprovaram reconciliação HMAC concorrente entre pools e rollback transacional. As páginas de login/cadastro, provider de autenticação, logout e encerramento de outras sessões estão implementados. Rotação/anti-reuso de sessão e invalidação após futuras mudanças de credenciais aguardam aprovação explícita de escopo (ADR-0014). Estão bloqueados por falta de ambiente representativo: carga Argon2id, rotação HMAC operacional multi-instância e E2E com proxy/ingress real. Não abrir PR até concluir as validações e decisões pendentes da FEAT-003.

## Checkpoint de continuidade — 2026-11-30

- Branch: `feat/FEAT-003-authentication-session-abuse-protection`.
- Branch de implementação: `feat/FEAT-003-authentication-session-abuse-protection`.
- CI #392 (`46338549342`) passou: migrations PostgreSQL, Prisma generate, format, lint, typecheck, 182 testes em 29 arquivos, build e 3 jornadas E2E Chromium.
- A PR draft #24 foi fechada intencionalmente por ter sido criada antes da conclusão da Feature. Não houve merge; não existe PR aberta.
- A próxima PR será única para FEAT-003 e só será aberta após concluir os itens pendentes e revisar o diff completo.
- Os testes não devem ser alterados apenas para passar. Falhas devem ser investigadas contra requisitos e corrigidas na implementação ou, se houver defeito demonstrável no próprio teste, corrigidas preservando a verificação do comportamento de negócio.
- BLOQUEADOS até haver ambiente representativo: teste de carga Argon2id, rotação operacional HMAC multi-instância e E2E com proxy/ingress real. Monitoramento em staging/produção também não foi executado.


## Testes E2E de navegador

A adoção do Playwright foi aprovada. A suíte cobre cadastro, login de conta sem e-mail verificado, cookie HttpOnly, logout, rejeição de credenciais inválidas, persistência de sessão e revogação de outra sessão autenticada. As 3 jornadas passaram na CI #392 (`46338549342`), junto com 182 testes em 29 arquivos, format, lint, typecheck e build. A mesma CI aprovou os testes PostgreSQL de reconciliação concorrente e rollback transacional HMAC. A suíte confirma que contas com `emailVerifiedAt = null` podem fazer login e usar normalmente a plataforma.


## Checkpoint de entrega parcial — 2026-11-30

**Estado mantido: IN_PROGRESS.** Este checkpoint entrega o que está implementado e validado até aqui; não declara a Feature concluída.

### Entrega disponível para revisão

- API: cadastro público CLIENT/PROVIDER, login, sessão atual, logout, encerramento de outras sessões, Origin/CSRF, autenticação interna da API e endpoints administrativos de bloqueio/desbloqueio e consulta de alertas.
- Segurança e persistência: Argon2id com admissão global, sessões PostgreSQL, cookies, proteção progressiva por conta/IP, normalização IPv4/IPv6 e proxies confiáveis, eventos/alertas auditáveis e retenção BullMQ/Redis.
- Web: BFF same-origin e jornadas de cadastro/login, sessão, logout e encerramento de outras sessões.
- Regras preservadas: contas com `emailVerifiedAt = null` podem autenticar e usar recursos permitidos; verificação de e-mail e recuperação de senha permanecem simulações desativadas, sem envio de mensagens, tokens/links ou mutação real de estado/senha.
- Testes: unitários, integração PostgreSQL/Redis e Playwright Chromium.

### Evidência de CI

A CI #392 (`46338549342`) concluiu com sucesso: migrations PostgreSQL, Prisma Client, format, lint, typecheck, 182 testes em 29 arquivos, build e 3 jornadas E2E Chromium. Os testes de reconciliação concorrente HMAC entre pools e rollback transacional também foram aprovados. Isso valida o SHA executado naquela CI; não substitui testes operacionais em infraestrutura representativa.

### Pendências para concluir FEAT-003

1. Executar teste de carga/calibração Argon2id e do atraso progressivo em runtime representativo, validando consumo de CPU/memória, latência, capacidade e limites operacionais. A desconexão HTTP e liberação da capacidade já passaram na integração HTTP/PostgreSQL da CI #476.
2. Validar rotação operacional das chaves HMAC entre múltiplas instâncias, incluindo rollout/rollback e compatibilidade de versões em ambiente representativo. Os testes PostgreSQL de concorrência entre pools e rollback transacional já passaram; a operação real multi-instância continua BLOQUEADA por ausência de ambiente.
3. Validar a cadeia real de proxy/ingress, confiança de CIDRs e propagação do IP do cliente em ambiente representativo. Os testes automatizados de normalização e proxies confiáveis não substituem essa validação.
4. A validação de integração dos fluxos administrativos positivos, revogação de sessões, auditoria e rejeição de alvo administrativo passou na CI #392. A cobertura adicional para ator CLIENT não autorizado e repetição de transições (409) passou na CI #463 (`46341506887`), junto com 184 testes em 29 arquivos, build e 3 jornadas E2E Chromium.
5. Concluir a revisão de segurança e do diff integral da branch, incluindo rede privada da API, configuração de secrets, cookies em HTTPS, observabilidade e comportamento fail-closed.
6. Integrar guards/autorização às futuras operações de domínio à medida que esses módulos forem implementados; o escopo atual entrega a fundação de autenticação e as rotas administrativas descritas.
7. Rotação/anti-reuso de sessão e invalidação por alteração futura de credenciais permanecem fora da implementação até decisão explícita sobre escopo/ADR-0014. Não implementar por inferência.
8. Verificação de e-mail e recuperação reais continuam fora do escopo aprovado; permanecem simulações desativadas.

### Estado GitHub

- PR #24: https://github.com/CampiteliRafael/ponte-servicos/pull/24 — integrada à `main` em `c04e0be8ad2438bdf573365d76d5c3dcfe61e4ef`.
- PRs temporárias #25 e #26: fechadas, sem merge; foram usadas apenas na investigação/validação E2E.
- Ajustes complementares: `fix/FEAT-003-remaining-validation-post-merge`, criada a partir da `main` atualizada após o merge da PR #24. Nenhum ajuste complementar foi integrado.


## Atualização pós-merge — 2026-11-30

A entrega parcial da FEAT-003 foi integrada à `main` pela PR #24 (merge commit `c04e0be8ad2438bdf573365d76d5c3dcfe61e4ef`). A Feature continua `IN_PROGRESS`; o merge da implementação parcial não representa conclusão da Feature.

Na revisão posterior, confirmou-se que a integração HTTP/PostgreSQL já cobria os fluxos positivos ADMIN/SUPER_ADMIN, auditoria, revogação de sessões, rejeição de login durante bloqueio, desbloqueio sem restauração de sessões e rejeição de alvo administrativo (CI #392). A branch `fix/FEAT-003-remaining-validation-post-merge` ampliou a regressão para ator CLIENT sem permissão e repetição de transições inválidas (409); os novos cenários passaram na CI #463 (`46341506887`).


## Validação dos ajustes pós-merge — 2026-11-30

Na branch `fix/FEAT-003-remaining-validation-post-merge`, a integração HTTP/PostgreSQL passou a verificar que:
- um ator CLIENT autenticado recebe 403 ao tentar bloquear outra conta;
- repetir um bloqueio já aplicado retorna 409;
- repetir um desbloqueio já aplicado retorna 409;
- as transições inválidas não geram auditoria adicional, preservando as quatro entradas esperadas dos dois ciclos válidos ADMIN/SUPER_ADMIN.

**CI #463 (`46341506887`) — sucesso:** migrations PostgreSQL, Prisma Client, Prettier, ESLint, typecheck, 184 testes em 29 arquivos, build, instalação do Chromium e 3 jornadas E2E. O SHA de código validado foi `9ef7cc3924f34d1a6ec85ad104d24729681d499b`. A Feature continua `IN_PROGRESS`; esta validação não cobre testes operacionais de produção.


## Validação de cancelamento HTTP — 2026-11-30

A regressão `cancels a pending progressive login delay when the HTTP client disconnects` foi adicionada à `authentication-http.integration.spec.ts`. O teste usa API HTTP real e PostgreSQL, provoca um atraso após falhas inválidas, encerra a conexão do cliente durante a espera e confirma a liberação da capacidade pendente. **CI #476 (`46344827939`) — sucesso:** migrations PostgreSQL, Prisma Client, Prettier, ESLint, typecheck, 185 testes em 29 arquivos, build, instalação do Chromium e 3 jornadas E2E Chromium. SHA validado: `70d6b330fcc95a41d5d2c09d8d441428fb15af48`.

Essa evidência fecha a validação automatizada da desconexão HTTP, mas não o teste de carga em runtime representativo. Permanecem pendentes o benchmark/calibração Argon2id e atraso progressivo, rotação operacional HMAC multi-instância, proxy/ingress real e revisão de segurança/infraestrutura. A Feature continua `IN_PROGRESS`.
