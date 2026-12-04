# TASK-014 — Capacidade limitada para atraso progressivo de respostas de login

- **Feature:** FEAT-003 — Autenticação, sessão e proteção contra abuso
- **Estado:** IN_PROGRESS
- **Data:** 2026-11-29
- **Requisitos relacionados:** ADR-0013, ADR-0016
- **Dependências:** TASK-012 — Admissão global Argon2id; ADR-0016 Accepted
- **Branch:** `feat/FEAT-003-authentication-session-abuse-protection`

## Objetivo

Implementar o mecanismo assíncrono e limitado que mantém respostas de login inválido aguardando o atraso progressivo, sem bloquear o event loop nem criar fila adicional, respeitando os limites aprovados.

## Decisões aplicadas

- Máximo de 32 respostas simultaneamente aguardando atraso por instância.
- Sem fila adicional: saturação lança `ServiceUnavailableException` com mensagem genérica, resultando em HTTP 503 sem revelar o motivo interno.
- Atraso aceito entre 1 e 2.000 ms; a política de cadência escolhe 250, 500, 1.000 ou 2.000 ms.
- Timeout de segurança de 3 segundos.
- Cancelamento por `AbortSignal` libera imediatamente timers e capacidade.
- Encerramento do módulo cancela e libera todas as esperas.
- O serviço é apenas um mecanismo de infraestrutura: deve ser chamado somente depois que Argon2id confirmar senha inválida e o estado persistido indicar penalidade ativa. A espera também fecha a corrida entre a checagem inicial e o registro do listener de abort. Credenciais válidas nunca devem passar por este atraso.

## Implementação

- Criado `ProgressiveLoginDelayService` com limite de 32 esperas, temporizador assíncrono, timeout defensivo de 3 segundos e cancelamento.
- Exceções distintas para saturação, cancelamento e timeout, sem incluir conta, IP ou estado de penalidade.
- Serviço registrado e exportado pelo `AppModule`.
- Criada suíte unitária para atraso, saturação sem fila, cancelamento, sinal previamente cancelado, validação dos intervalos e encerramento do módulo.

## Critérios de conclusão

- [x] Mecanismo de espera assíncrona implementado.
- [x] Capacidade de 32 respostas sem fila adicional implementada.
- [x] Cancelamento e liberação de recursos implementados.
- [x] Serviço registrado no módulo NestJS.
- [x] Testes unitários executados e aprovados na CI `46338549342` (CI #392).
- [x] Formatação, lint, typecheck e build aprovados na CI `46338549342`.
- [x] Saturação mapeada para HTTP 503 genérico pelo NestJS.
- [x] Integração ao fluxo de login real após verificação Argon2id e persistência da falha; credenciais válidas não recebem atraso.
- [x] Teste de desconexão HTTP durante atraso progressivo e liberação da capacidade pendente, validado com PostgreSQL real na CI #476 (`46344827939`).
- [ ] Teste de carga no runtime representativo — BLOQUEADO: não há ambiente de staging/produção nem perfil de tráfego aprovado disponível para essa calibração.

## Testes

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Atraso assíncrono e liberação da posição | Unitário | APROVADO na CI `46338549342` | `progressive-login-delay.service.spec.ts` |
| 33ª resposta rejeitada sem fila e status HTTP 503 | Unitário | APROVADO na CI `46338549342` | `progressive-login-delay.service.spec.ts` |
| Cancelamento libera capacidade imediatamente | Unitário | APROVADO na CI `46338549342` | `progressive-login-delay.service.spec.ts` |
| Sinal já cancelado não reserva capacidade | Unitário | APROVADO na CI #392 | `progressive-login-delay.service.spec.ts` |
| Abort entre checagem inicial e registro do listener libera capacidade | Unitário | APROVADO na CI #392 | `progressive-login-delay.service.spec.ts` |
| Intervalos inválidos rejeitados | Unitário | APROVADO na CI `46338549342` | `progressive-login-delay.service.spec.ts` |
| Encerramento cancela esperas pendentes | Unitário | APROVADO na CI `46338549342` | `progressive-login-delay.service.spec.ts` |
| Desconexão HTTP durante atraso cancela a espera e libera a capacidade | Integração HTTP/PostgreSQL | APROVADO na CI #476 (`46344827939`) | `authentication-http.integration.spec.ts` |

## Limitações

O mecanismo está integrado ao `AuthService`: o atraso é solicitado somente após Argon2id confirmar credencial inválida e a persistência indicar penalidade ativa; o maior atraso entre conta/IP é aplicado. O controller associa o cancelamento ao fechamento da resposta HTTP. A saturação resulta em HTTP 503 genérico. Testes unitários e integração HTTP/PostgreSQL foram aprovados na CI #476 (`46344827939`). BLOQUEADO: testes de carga e calibração em runtime representativo dependem de ambiente de staging/produção com perfil de tráfego e recursos definidos.



## Integração HTTP — 2026-11-29

`AuthController` conecta o `AbortSignal` ao evento `close` da resposta. Se o cliente desconectar enquanto a resposta aguarda, a espera é cancelada e a capacidade é liberada. O mecanismo continua sem fila adicional e não atrasa credenciais corretas.


## Validação de desconexão HTTP — 2026-11-30

Foi acrescentado um teste HTTP/PostgreSQL que envia tentativas inválidas até iniciar um atraso progressivo, encerra a conexão do cliente enquanto a resposta aguarda e confirma que `ProgressiveLoginDelayService.pendingCount` retorna ao valor anterior. A CI #476 (`46344827939`) passou com migrations PostgreSQL, Prettier, ESLint, typecheck, 185 testes em 29 arquivos, build e 3 jornadas E2E Chromium. A validação confirma o cancelamento no servidor HTTP de teste; não substitui benchmark de carga nem teste de proxy/ingress real.
