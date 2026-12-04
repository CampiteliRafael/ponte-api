# ADR-0010 — Proteção CSRF por token e validação de origem

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

A aplicação utiliza autenticação baseada em sessão identificada por cookie. Como navegadores podem anexar cookies automaticamente às requisições, é necessário mitigar requisições forjadas iniciadas por outros sites.

Os atributos SameSite, HttpOnly e Secure são importantes, mas não substituem uma estratégia explícita de validação CSRF para operações que alteram estado.

## Alternativas consideradas

- Confiar somente nos atributos SameSite do cookie.
- Utilizar token CSRF sem validação de origem.
- Combinar token CSRF associado à sessão com validação de Origin.

## Decisão

Adotar defesa em camadas:

1. O NestJS emitirá e validará um token CSRF associado à sessão autenticada.
2. O frontend Next.js obterá o token por mecanismo disponibilizado pela API e o enviará em cabeçalho HTTP próprio nas requisições que alteram estado.
3. O backend exigirá token válido em requisições mutáveis, como POST, PUT, PATCH e DELETE. Operações de leitura não deverão alterar estado.
4. O backend validará o cabeçalho Origin contra uma lista explícita de origens autorizadas.
5. Os atributos SameSite, HttpOnly e Secure permanecerão como proteções complementares.
6. A configuração CORS será restritiva e coerente com as origens utilizadas pela aplicação.

## Consequências

### Benefícios
- Reduz a possibilidade de um site externo induzir o navegador a executar operações autenticadas não intencionais.
- Mantém a validação de segurança no backend.
- Combina um segredo não anexado automaticamente pelo navegador com uma verificação explícita de origem.

### Detalhes pendentes para implementação
- Endpoint e formato de obtenção do token.
- Nome do cabeçalho HTTP.
- Ciclo de vida e renovação do token.
- Comportamento para requisições sem Origin e eventual fallback controlado por Referer.
- Lista exata de origens permitidas e configuração CORS.
- Testes unitários, de integração e E2E dos cenários de rejeição e sucesso.

Esta ADR registra a estratégia aprovada, não uma implementação concluída.

## Revisão

Revisar a decisão se a arquitetura de comunicação entre Next.js e NestJS, o modelo de cookies ou os requisitos de implantação demonstrarem necessidade de ajuste.

## Complemento aprovado — 2026-11-28

- O token CSRF permanece válido durante a sessão autenticada.
- Cada nova sessão recebe um token novo.
- Logout ou revogação da sessão invalida o token associado.
- Não haverá renovação a cada requisição.
- O token será obtido pelo navegador por fluxo mediado pelo Next.js/BFF e enviado em cabeçalho próprio nas operações mutáveis.
- POST, PUT, PATCH e DELETE exigem token válido e `Origin` autorizado.
- A allowlist de origens será explícita e configurada por ambiente; não serão usados curingas.
- Requisições mutáveis sem `Origin` serão rejeitadas; não haverá fallback para `Referer`.
- O BFF preservará o `Origin` original do navegador e o cabeçalho CSRF ao encaminhar a chamada ao NestJS.

Permanecem para implementação a escolha do endpoint e nome do cabeçalho, a lista concreta de origens por ambiente e os testes. A configuração CORS deverá refletir o fato de que o navegador acessa o Next.js na mesma origem e não a API privada diretamente.
