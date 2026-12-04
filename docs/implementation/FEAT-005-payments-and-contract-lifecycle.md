# FEAT-005 — Contratação, execução e pagamentos Staging

- **Estado:** DONE — implementação, validação automatizada e E2E autenticado com Gateway Staging aprovados; PR #41 integrada à main.
- **Data:** 2026-11-30
- **Requisitos/regras:** seções 3 e 4 de [Requisitos Funcionais](../02-functional-requirements.md)
- **Dependências:** FEAT-004 (solicitações, propostas e contratação inicial), já integrada à `main` pela PR #40; FEAT-003 (sessão, autorização e CSRF); PostgreSQL/Prisma; worker BullMQ/Redis.
- **Branch:** `feat/FEAT-005-payments-and-gateway-staging`
- **Base:** `main`, incluindo o merge da FEAT-004 (`ff80aa004eba6f3d4b1ff39077331be0cc0a401b`).

## Objetivo

Completar o ciclo principal após o aceite da proposta: iniciar o pagamento do sinal, autorizar a execução somente após a aprovação simulada explicitamente identificada do Staging, registrar a conclusão pelo prestador, disponibilizar o saldo e manter histórico de tentativas e estados.

## Incluído

- Criar o registro local INITIAL de forma atômica com a contratação.
- Criar registros independentes INITIAL e FINAL, com cálculo em centavos: sinal = metade arredondada para baixo; saldo = diferença exata.
- Integrar o backend ao Juntos Se Faz Gateway Staging por Bearer Token.
- Persistir tentativas locais, referência, identificador externo, método, estado e marcação de simulação.
- PIX e cartão à vista, sem armazenar dados de cartão.
- Impedir duas tentativas ativas na mesma etapa e preservar tentativas anteriores.
- Disponibilizar ações explícitas de simulação de aprovação/recusa no Staging; aprovação simulada move somente o fluxo demonstrativo e permanece identificada como simulada.
- Permitir conclusão do serviço somente pelo prestador participante e com contrato IN_PROGRESS.
- Criar o pagamento FINAL e prazo de 24 horas após a conclusão.
- Worker recorrente para reconciliar/cancelar pagamentos iniciais vencidos e reabrir a solicitação somente dentro da validade original.
- Marcar lembrete de pagamento final vencido e exibir aviso persistente no painel de contratações; não cancelar a contratação.
- Histórico financeiro visível somente aos participantes da contratação.

## Decisões técnicas

- Um registro Payment por contratação/etapa e N PaymentAttempt por Payment.
- Índice único parcial no PostgreSQL garante uma única tentativa PENDING/PROCESSING por etapa.
- A chamada externa ocorre somente no NestJS; o token `JUNTOS_SE_FAZ_API_TOKEN` nunca é enviado ao navegador.
- O adaptador usa base URL fixa do Staging, timeout de 15 segundos, sem retry HTTP automático e valida a resposta antes de persistir.
- O histórico local é a fonte persistente. A API Staging não persiste pagamentos e suas operações de consulta são demonstrativas.
- O Staging não comprovou webhooks automáticos, assinatura ou retry; nenhum webhook é declarado como implementado.
- O worker reutiliza o scheduler recorrente existente. A execução é horária, portanto a aplicação processa prazos vencidos na próxima recorrência, não como temporizador de precisão.
- O marcador `finalPaymentReminderAt` gera um aviso in-app no painel de contratações sem introduzir um módulo genérico de notificações nesta Feature.

## Fora desta entrega

- Processamento financeiro real, liquidação ou transferência de dinheiro.
- Custódia, carteira, split automático ou parcelamento.
- Webhooks externos reais e reconciliação de transações financeiras reais.
- Reembolso ou disputa financeira efetiva; o Staging apenas simula essas operações.
- Armazenamento/recebimento de número de cartão, CVV ou credenciais financeiras.
- Notificações por e-mail, SMS ou push.
- Fluxos administrativos de conciliação financeira.

## Critérios de aceite

- [x] Persistência de Payment e PaymentAttempt com migration e constraints.
- [x] Adaptador HTTP autenticado para criação e ações documentadas do Staging.
- [x] Criação do pagamento INITIAL na mesma transação do aceite da proposta.
- [x] API de criação de tentativas e simulação explícita de aprovação/recusa.
- [x] Idempotência por etapa e índice único parcial para tentativa ativa.
- [x] Transição para IN_PROGRESS somente após aprovação Staging validada e marcada como simulada.
- [x] Conclusão do serviço pelo prestador participante e criação do saldo FINAL.
- [x] Transição para PAID somente após aprovação Staging da etapa FINAL.
- [x] Expiração do sinal, cancelamento e reabertura condicionada à validade original.
- [x] Aviso persistente de pagamento final vencido sem cancelar a contratação.
- [x] Painel web de contratações, métodos, status e histórico de tentativas.
- [x] Testes unitários executados: 35 arquivos e 227 testes aprovados na CI.
- [x] Teste PostgreSQL de persistência, etapas, unicidade e tentativas executado na CI com banco dedicado.
- [x] E2E completo de pagamentos executado com token do Gateway Staging: CI #741 recebeu o secret (`***` nos logs) e aprovou a jornada autenticada de contratação, sinal e saldo.
- [x] Formatação, lint, typecheck, testes e build aprovados no SHA `852176932bd2223d52ceadfadbaccd2c4be7af17`.
- [x] Docker Compose validado, imagens construídas, stack iniciada e smoke tests aprovados na CI #735.
- [x] CI #735 verde no SHA `852176932bd2223d52ceadfadbaccd2c4be7af17`; E2E de pagamentos ignorado por secret vazio.
- [x] CI #736: execução inicial verde com E2E ignorado antes do cadastro do secret; rerun autenticado após cadastro do secret executou o E2E e falhou por seletor Playwright ambíguo (não considerar a execução completa aprovada).
- [x] Nova execução CI #741 iniciada após o cadastro do secret; cenário E2E autenticado executado e aprovado.
- [ ] Revisão final do diff e aprovação da PR.

## Cenários de validação integrada

| Cenário | Tipo | Resultado |
|---|---|---|
| Aceite cria contrato e pagamento INITIAL na mesma transação | Unitário + PostgreSQL | Suíte unitária aprovada; persistência e constraints PostgreSQL aprovadas na CI #735 |
| Duas tentativas ativas na mesma etapa são impedidas | Unitário + índice PostgreSQL | Teste unitário e índice único parcial exercitado no PostgreSQL |
| Cliente inicia pagamento PIX/cartão | E2E + gateway Staging | Aprovado na CI #741 com secret disponível; fluxo Staging simulado |
| Aprovação simulada do sinal libera IN_PROGRESS | Unitário + E2E | Teste unitário e E2E aprovados na CI #741 |
| Recusa simulada permite nova tentativa sem duplicar Payment | Unitário + E2E | Regras locais cobertas por testes unitários; E2E cobre o caminho de aprovação Staging |
| Prestador não participante ou contrato fora de IN_PROGRESS não conclui serviço | Unitário + autorização | Cobertura unitária aprovada |
| Conclusão cria saldo igual à diferença exata | Unitário + PostgreSQL | Cobertura unitária e persistência aprovadas |
| Aprovação simulada do saldo marca contrato PAID | Unitário + E2E | Teste unitário e E2E aprovados na CI #741 |
| Prazo inicial cancela contrato e reabre solicitação válida | Unitário + worker | Cobertura unitária aprovada |
| Prazo final cria aviso e mantém contratação pendente | Unitário + worker | Cobertura unitária aprovada |

## Limitações e riscos

- A aprovação do Staging é uma simulação explícita, não uma evidência de recebimento real. A interface informa essa limitação.
- A API Staging não persiste o recurso e não permite reconciliação financeira real. O banco local mantém o histórico e a ação de aprovação/recusa chama os endpoints simulados documentados.
- Histórico de CI: #735 aprovou as verificações, mas ignorou o E2E de pagamentos por secret ausente; #736 executou o cenário autenticado no rerun e falhou por seletor Playwright ambíguo; #738 repetiu uma falha de seletor; #739 corrigiu o seletor do E2E de pagamentos, que passou, mas outro teste E2E falhou durante o login; #740 foi cancelada pela atualização seguinte; #741 passou integralmente após os helpers E2E aguardarem a confirmação de cadastro antes de navegar ao login.
- O secret de Actions `JUNTOS_SE_FAZ_API_TOKEN` está disponível no job E2E da CI #741 (valor mascarado). Seu valor não deve ser incluído em arquivos, commits ou logs.
- A regra de duas etapas pode produzir sinal de zero centavos para proposta de apenas um centavo. Os requisitos não definem valor mínimo; a API recusa iniciar uma etapa sem valor pagável. Definir um mínimo comercial exige decisão de produto e não foi presumido nesta Feature.
- O processamento de deadlines pelo scheduler horário pode ocorrer até uma recorrência após o instante exato do prazo.

## Evidências

- CI #735: https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46493922182
- Documentação oficial Staging: https://www.juntosefaz.com.br/gateway/docs
- PR dependência FEAT-004: https://github.com/CampiteliRafael/ponte-servicos/pull/40
- PR desta Feature: [#41](https://github.com/CampiteliRafael/ponte-servicos/pull/41), merged em 2026-11-30 (merge commit `65fec9693f418aadd3100371eb3ef46e2c160eab`).
