# DEC-006 — Estratégia inicial de autenticação e governança de regras de negócio

- **Estado:** DONE (decisão documental)
- **Data:** 2026-11-28
- **Requisitos relacionados:** autenticação, sessão, autorização e proteção das regras de negócio
- **Dependências:** ADR-0008; definições de produto e requisitos funcionais

## Objetivo

Registrar a estratégia de autenticação aprovada e a exigência de aprovação explícita antes de qualquer alteração de código que possa afetar regras de negócio.

## Decisões aprovadas

### Autenticação

- Cadastro e login por e-mail e senha.
- Senhas armazenadas somente como hashes Argon2id, gerados no backend NestJS; parâmetros operacionais serão definidos durante a implementação (ADR-0012).
- Sessão identificada por cookie com atributos HttpOnly, Secure e SameSite.
- Expiração após 30 minutos de inatividade.
- Duração máxima absoluta de 24 horas (1 dia) desde a criação da sessão.
- A atividade válida renova o prazo de inatividade, sem ultrapassar o limite absoluto de 24 horas.
- Proteção CSRF baseada em token associado à sessão, validado pelo NestJS nas requisições que alteram estado.
- Validação do cabeçalho Origin pelo backend, usando lista explícita de origens autorizadas.
- Next.js responsável pelas interfaces de autenticação.
- NestJS responsável por autenticar, validar sessões, validar CSRF e aplicar autorização no backend.
- Verificação de e-mail incluída no MVP, com token/link seguro gerado e validado no backend antes do acesso às funcionalidades principais.
- Recuperação de senha incluída no MVP, com token/link seguro de uso único e validade limitada.
- Disponibilização dos links de verificação e recuperação por mecanismo local/simulado no ambiente de desenvolvimento; integração com provedor real de envio de e-mails desativada e fora do MVP.
- Limitação de tentativas de autenticação com bloqueio temporário progressivo; sem bloqueio permanente automático por tentativas. Os limites e parâmetros operacionais permanecem pendentes (ADR-0013).
- Logout invalida somente a sessão atual.
- Alteração autenticada de senha, recuperação de senha concluída, alteração de e-mail confirmada, bloqueio administrativo e desativação/encerramento da conta invalidam todas as sessões existentes.
- Bloqueio administrativo impede novas autenticações até o desbloqueio; após desbloqueio, é necessário novo login e sessões anteriores não são restauradas.
- Bloqueio temporário por tentativas de autenticação não invalida automaticamente sessões já autenticadas.
- Desativação do perfil público de prestador não invalida a sessão da conta.
- O usuário pode encerrar todas as outras sessões, preservando a sessão atual; painel completo de dispositivos fica fora do MVP.
- Após autenticação bem-sucedida, será utilizado identificador de sessão novo, sem reutilização de identificadores anteriores (ADR-0014).

### Governança das regras de negócio

Nenhuma alteração de código que possa modificar, afetar, enfraquecer, ampliar, restringir ou reinterpretar uma regra de negócio poderá ser implementada sem comunicação prévia e aprovação explícita do responsável pelo projeto.

O procedimento obrigatório é:

1. Identificar a regra de negócio potencialmente afetada.
2. Explicar o comportamento atual, a mudança proposta, a motivação, os impactos e os cenários de risco.
3. Apresentar a alteração planejada e, quando útil, alternativas.
4. Aguardar aprovação explícita antes de modificar o código afetado.
5. Implementar somente o escopo aprovado e validar os comportamentos com testes de regressão.
6. Atualizar requisitos, documentação e registro de implementação quando aplicável.

Se durante uma tarefa surgir um impacto de negócio não identificado inicialmente, interromper a parte afetada, comunicar o impacto e solicitar aprovação. Trabalho técnico independente que não altere nem comprometa o comportamento de negócio poderá prosseguir, desde que permaneça dentro do escopo autorizado.

Na dúvida sobre se uma alteração afeta uma regra de negócio, tratá-la como potencialmente impactante e pedir aprovação antes de prosseguir.

Exemplos de áreas protegidas incluem estados e transições, permissões e elegibilidade, cálculos e valores, etapas de pagamento, aceite e cancelamento, prazos, notificações com efeito no fluxo e critérios de conclusão. A lista é ilustrativa, não limitante.

Correções de bugs também exigem aprovação quando a correção modificar o comportamento observável ou a interpretação de uma regra. Uma refatoração que preserve o comportamento pode seguir o escopo técnico aprovado, mas deve ter equivalência validada por testes adequados.

## Itens ainda pendentes

- Detalhes técnicos de renovação do identificador, revogação e limpeza das sessões (armazenamento e política de expiração definidos no ADR-0009).
- Parâmetros finais do cookie.
- Detalhes de transporte do token CSRF, endpoint de obtenção, cabeçalho HTTP, ciclo de renovação e política para requisições sem Origin.
- Lista final de origens permitidas e configuração CORS.
- Parâmetros operacionais do Argon2id para hash de senha.
- Detalhes técnicos dos fluxos locais/simulados de verificação de e-mail e recuperação de senha (disponibilização dos links, validade dos tokens e limites de solicitação).
- Parâmetros operacionais da limitação progressiva de tentativas (limites, janela, progressão, duração, escopo e controles contra abuso).
- Detalhes técnicos da revogação imediata, encerramento das outras sessões, rotação do identificador e limpeza de sessões (política geral definida no ADR-0014).
- Comunicação Next.js ↔ NestJS.

## Validação documental

- [x] Aprovação explícita da estratégia geral de autenticação.
- [x] Aprovação explícita da regra de governança de alterações de negócio.
- [x] Estratégia CSRF por token e validação de Origin aprovada.
- [x] ADR-0008 atualizado.
- [x] Política de invalidação e gerenciamento de sessões aprovada e registrada no ADR-0014.
- [ ] Implementação da autenticação e proteção CSRF — ainda não iniciada.
- [ ] Testes automatizados — ainda não aplicáveis, pois não há código implementado.

## Limitações

Este registro documenta decisões. Não representa autenticação ou proteção CSRF implementadas, testes executados ou aplicação configurada.

## Complemento de decisões aprovado — 2026-11-28

### Tokens de verificação e recuperação
- Verificação de e-mail: validade de 24 horas.
- Recuperação de senha: validade de 30 minutos.
- Tokens de uso único; invalidação após uso; novo token invalida o anterior do mesmo fluxo.
- Persistir somente hash/representação protegida do token.
- Links disponibilizados por mecanismo restrito ao ambiente de desenvolvimento, sem respostas públicas da API ou logs comuns.
- Não haverá envio real de e-mail no MVP.

### Cookie e sessões
- Cookie: `HttpOnly`, `SameSite=Lax`, `Path=/`, sem `Domain`; `Secure` em produção/HTTPS e desabilitado somente em HTTP local.
- Permanecem os limites de 30 minutos de inatividade e 24 horas absolutas.

### CSRF e origem
- Token associado à sessão e válido durante a sessão; novo token por nova sessão; invalidação no logout/revogação.
- Operações POST, PUT, PATCH e DELETE exigem token e `Origin` autorizado.
- Allowlist explícita por ambiente, sem curingas. Ausência de `Origin` em requisição mutável implica rejeição; sem fallback para `Referer`.

### Comunicação e API
- Navegador → Next.js BFF → NestJS server-to-server.
- API privada na rede interna no MVP; credencial interna em variável de ambiente, não exposta ao navegador nem a logs/repositório.
- Preservar cookie, `Set-Cookie`, `Origin` original e cabeçalho CSRF; não confiar em cabeçalhos de identidade do cliente.
- Timeout de 15 segundos; limite geral de corpo de 1 MB; uploads terão limites próprios.
- API REST/JSON em `/api/v1`, documentada com Swagger/OpenAPI.
- NestJS realiza validação definitiva via DTOs e rejeita propriedades não permitidas.
- Rate limiting geral: 100 requisições/minuto/IP, HTTP 429 ao exceder; rotas sensíveis mantêm limites específicos.
- Paginação no backend: padrão 20, máximo 100 por página.

### Auditoria e alertas
- 5 tentativas negadas em 5 minutos: alerta.
- 10 tentativas negadas em 15 minutos: alerta de prioridade elevada.
- Contagem independente por usuário e IP.
- Registro no PostgreSQL e consulta na área administrativa; sem notificação externa no MVP.

A progressão de bloqueio temporário foi aprovada, mas seus valores exatos de sequência/duração não puderam ser confirmados no material recuperado nesta atualização. Não serão inventados; registrar a sequência numérica antes de implementar esse controle.

## Situação após a consolidação documental

- [x] Decisões de cookie, CSRF, origem, BFF, API, timeout, tamanho geral, rate limiting geral e paginação registradas.
- [x] Validade e ciclo de vida dos tokens locais registrados.
- [x] Política de disponibilização local dos links registrada.
- [x] Auditoria e limiares de alertas registrados.
- [ ] Registrar a sequência numérica exata dos bloqueios progressivos antes da implementação do rate limiter de autenticação.
- [ ] Implementar autenticação, sessões, CSRF e controles de segurança.
- [ ] Executar testes automatizados após implementação.

Este complemento é documental; não declara funcionalidades implementadas ou testadas.
