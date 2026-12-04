# DEC-008 — Estratégia de proteção CSRF

- **Estado:** DONE (decisão documental)
- **Data:** 2026-11-28
- **Requisitos relacionados:** autenticação, sessão, segurança de requisições e proteção de dados
- **Dependências:** ADR-0008; ADR-0010; decisão de comunicação Next.js ↔ NestJS

## Objetivo

Registrar a estratégia aprovada para mitigar ataques CSRF na autenticação baseada em cookies.

## Decisão aprovada

- Utilizar token CSRF associado à sessão autenticada.
- O NestJS será responsável por emitir e validar o token.
- O Next.js obterá o token pela API e o enviará em cabeçalho HTTP próprio nas requisições que alteram estado.
- O backend validará o token nas requisições mutáveis (POST, PUT, PATCH e DELETE).
- O backend validará o cabeçalho Origin contra uma lista explícita de origens autorizadas.
- SameSite, HttpOnly e Secure permanecem como camadas complementares.
- CORS deverá permitir somente origens necessárias e explicitamente autorizadas.

## Detalhes pendentes

- Endpoint e formato de entrega do token.
- Nome do cabeçalho HTTP.
- Ciclo de vida e renovação do token.
- Política para requisições sem Origin e eventual fallback controlado por Referer.
- Lista final de origens permitidas e configuração CORS.
- Testes técnicos a serem implementados com a aplicação.

## Validação documental

- [x] Aprovação explícita da estratégia de token CSRF e validação de Origin.
- [x] ADR-0010 criado e indexado.
- [x] Documentos de segurança, arquitetura, autenticação e README revisados.
- [ ] Implementação da proteção CSRF — ainda não iniciada.
- [ ] Testes automatizados — ainda não aplicáveis, pois não há código implementado.

## Limitações

Este registro documenta uma decisão técnica. Não representa proteção CSRF implementada, auditoria de segurança ou testes executados.

## Complemento aprovado — 2026-11-28

- Token CSRF associado à sessão, válido durante toda a sessão.
- Nova sessão recebe token novo; logout ou revogação invalida o token anterior.
- Não haverá renovação a cada requisição.
- POST, PUT, PATCH e DELETE exigem token válido e `Origin` autorizado.
- Allowlist explícita por ambiente, sem curingas.
- Requisições mutáveis sem `Origin` são rejeitadas; não há fallback para `Referer`.
- O navegador obtém o token por fluxo mediado pelo Next.js; o BFF encaminha o cabeçalho CSRF e preserva o `Origin` original.
- A API NestJS é privada no MVP e recebe chamadas server-to-server autenticadas por credencial interna.

### Detalhes ainda técnicos
- Definir endpoint e nome exato do cabeçalho na implementação.
- Configurar origens concretas por ambiente.
- Definir CORS de acordo com o acesso same-origin do navegador ao Next.js.
- Implementar e executar testes unitários, de integração e E2E.

A estratégia está aprovada documentalmente; proteção CSRF ainda não foi implementada nem testada.
