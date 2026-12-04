# ADR-0001 — Seleção do Juntos Se Faz Gateway Staging

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

O desafio exige integração com pelo menos um gateway indicado e execução em ambiente Sandbox/Staging, sem movimentação de dinheiro real. A Pagsmile exigia onboarding e provisionamento de credenciais. O Juntos Se Faz disponibiliza documentação pública da API v1 e o projeto obteve um token de Staging.

## Alternativas consideradas

- **Pagsmile Sandbox:** documentação de Payin e Checkout hospedado; acesso dependente de onboarding e credenciais.
- **Juntos Se Faz Staging:** API pública com token Bearer e operações simuladas, com acesso de Staging já obtido.

## Decisão

Utilizar o Juntos Se Faz Gateway API v1 exclusivamente em Staging para a demonstração técnica.

A credencial será configurada somente no backend pela variável `JUNTOS_SE_FAZ_API_TOKEN`. O token não será armazenado neste repositório.

## Consequências

- A comunicação HTTP autenticada com uma API externa pode ser validada sem aguardar o onboarding da Pagsmile.
- O Staging documenta operações simuladas, sem persistência e sem movimentação financeira.
- A aplicação deverá manter seu próprio histórico de pagamentos e tentativas.
- Respostas `simulated: true` não poderão ser apresentadas como pagamentos reais.
- Não há evidência suficiente de entrega automática de webhooks ou execução real de reembolsos; esses recursos não serão declarados como funcionais sem validação adicional.
- A escolha atende à estratégia atual de demonstração, mas não valida um fluxo financeiro de produção.

## Revisão

Revisar se a documentação/serviço do Staging mudar, se o desafio exigir explicitamente persistência ou fluxo financeiro real em sandbox, ou se surgirem limitações que impeçam demonstrar os requisitos obrigatórios.
