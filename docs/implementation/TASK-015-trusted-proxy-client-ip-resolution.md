# TASK-015 — Resolução segura do IP do cliente atrás de proxies confiáveis

- **Feature:** FEAT-003 — Autenticação, sessão e proteção contra abuso
- **Estado:** IN_PROGRESS
- **Data:** 2026-11-29
- **Requisitos relacionados:** ADR-0013, ADR-0018
- **Dependências:** TASK-013 — Identificadores HMAC versionados
- **Branch:** `feat/FEAT-003-authentication-session-abuse-protection`

## Objetivo

Resolver o IP do cliente sem confiar em cabeçalhos encaminhados arbitrários, usando exclusivamente proxies/CIDRs explicitamente confiáveis e percorrendo a cadeia da direita para a esquerda.

## Decisões aplicadas

- Sem proxies confiáveis configurados, ignorar completamente `Forwarded` e `X-Forwarded-For` e usar o endereço remoto da conexão.
- Se o peer imediato não pertencer a um CIDR confiável, ignorar os cabeçalhos encaminhados.
- Se o peer imediato for confiável, aceitar um único formato de cabeçalho encaminhado; rejeitar presença simultânea de `Forwarded` e `X-Forwarded-For`.
- Percorrer a cadeia da direita para a esquerda enquanto o salto atual for confiável; retornar o primeiro endereço não confiável.
- Limitar o cabeçalho a 4 KiB e a cadeia a 10 endereços.
- Rejeitar endereços encaminhados malformados e configuração CIDR inválida.
- Normalizar IPv4/IPv6 e converter IPv4 mapeado em IPv6 para a identidade IPv4 antes da comparação/derivação.

## Implementação

- Criado `client-ip.ts` com normalização IPv4/IPv6, conversão de IPv4 mapeado, comparação CIDR e resolução de cadeia de proxies.
- `AuthIdentifierService` reutiliza a normalização compartilhada.
- Criado `parseTrustedProxyCidrs`, que valida a allowlist na inicialização, remove duplicatas e falha de forma fechada diante de entradas inválidas.
- Criado `client-ip.middleware.ts` e conectado em `main.ts` antes das rotas: o IP do peer é resolvido a partir do socket, cabeçalhos só são considerados quando o peer pertence a CIDR confiável, e endereços/cabeçalhos inválidos geram resposta genérica HTTP 400.
- A configuração é feita por `TRUSTED_PROXY_CIDRS`, lista separada por vírgulas. Ausente/vazia significa nenhum proxy confiável.
- Criadas suítes unitárias para resolver, configuração e middleware HTTP.

## Critérios de conclusão

- [x] Normalização canônica compartilhada.
- [x] Ignorar cabeçalhos encaminhados sem proxy confiável.
- [x] Exigir peer imediato confiável para considerar cabeçalhos.
- [x] Percorrer cadeia da direita para a esquerda.
- [x] Limitar cabeçalho a 4 KiB e cadeia a 10 saltos.
- [x] Rejeitar formatos malformados e cabeçalhos conflitantes.
- [x] Configuração explícita de CIDRs confiáveis por ambiente na inicialização da API via `TRUSTED_PROXY_CIDRS`.
- [x] Integração ao middleware HTTP global; `request.clientIp` fica disponível às rotas e serviços que receberem a requisição.
- [x] Testes unitários executados e aprovados na CI `46338549342` (CI #392).
- [ ] Testes E2E/segurança executados no runtime real.
- [x] Formatação, lint, typecheck e build aprovados na CI `46338549342`.

## Testes

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Cabeçalho ignorado sem proxy confiável | Unitário | APROVADO na CI `46338549342` | `client-ip.spec.ts`; `client-ip.middleware.spec.ts` |
| Peer imediato não confiável | Unitário | APROVADO na CI `46338549342` | `client-ip.spec.ts` |
| Cadeia percorrida da direita para esquerda | Unitário | APROVADO na CI `46338549342` | `client-ip.spec.ts` |
| Spoofing à esquerda do primeiro peer não confiável | Unitário | APROVADO na CI `46338549342` | `client-ip.spec.ts` |
| Forwarded com IPv6 e porta | Unitário | APROVADO na CI `46338549342` | `client-ip.spec.ts` |
| Cabeçalhos simultâneos/malformados rejeitados | Unitário | APROVADO na CI `46338549342` | `client-ip.spec.ts` |
| Limites de 4 KiB/10 endereços | Unitário | APROVADO na CI `46338549342` | `client-ip.spec.ts` |
| CIDR inválido rejeitado na inicialização | Unitário | APROVADO na CI `46338549342` | `client-ip.spec.ts` |
| Middleware HTTP popula `request.clientIp` e rejeita cabeçalho malformado | Unitário | APROVADO na CI `46338549342` | `client-ip.middleware.spec.ts` |

## Limitações

O resolvedor está integrado como middleware HTTP global e o `AuthController` encaminha `request.clientIp` ao `AuthService`, que deriva a identidade HMAC de IP para cada tentativa. `TRUSTED_PROXY_CIDRS` permanece vazio por padrão; ambientes atrás de proxy devem configurar somente os CIDRs controlados pela infraestrutura. Testes unitários e de integração foram executados e aprovados na CI `46338549342` (CI #392). BLOQUEADO: E2E/segurança com proxy real e validação dos CIDRs dependem da topologia de ingress/proxy do ambiente de staging, que não está disponível nesta execução.


## Integração ao login — 2026-11-29

O endpoint `POST /api/v1/auth/login` utiliza exclusivamente `request.clientIp` populado pelo middleware global; não lê cabeçalhos encaminhados diretamente no serviço de autenticação. Falha na resolução ou ausência de IP faz a autenticação falhar fechada.
