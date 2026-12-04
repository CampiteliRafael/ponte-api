# TASK-017 — Jornadas HTTP e interface de autenticação

- **Feature:** FEAT-003 — Autenticação, sessão e proteção contra abuso
- **Estado:** IN_PROGRESS
- **Data:** 2026-11-29
- **Requisitos relacionados:** seção 5 de `docs/02-functional-requirements.md`; ADR-0008; ADR-0013; ADR-0014; ADR-0016; ADR-0018
- **Dependências:** TASK-009, TASK-010, TASK-012, TASK-013, TASK-014, TASK-015 e TASK-016
- **Branch:** `feat/FEAT-003-authentication-session-abuse-protection`

## Objetivo

Entregar os endpoints HTTP e a interface web de cadastro, login, leitura de sessão, logout e encerramento das outras sessões, integrando persistência, Argon2id, HMAC de conta/IP, proteção progressiva, cookies, Origin e CSRF.

A verificação de e-mail e recuperação de senha permanecem desativadas/simuladas conforme decisão aprovada: não gerar tokens/links, não enviar e-mails e não alterar `emailVerifiedAt` ou senha por essas jornadas.

## Implementação

### API

- `POST /api/v1/auth/register`: cadastro público CLIENT/PROVIDER; papéis administrativos são rejeitados; duplicidade retorna conflito.
- `GET /api/v1/auth/csrf`: emite token pré-autenticação ou preserva/renova o token vinculado à sessão.
- `POST /api/v1/auth/login`: valida credenciais com Argon2id e admissão global; grava eventos SUCCESS/INVALID_CREDENTIALS; aplica penalidade e atraso aprovados; cria sessão persistida. Requisições desconectadas cancelam a espera na admissão; login válido abortado não cria sessão, e abort durante persistência revoga a sessão recém-criada.
- `GET /api/v1/auth/me`: valida sessão, renova expiração ociosa e retorna usuário.
- `POST /api/v1/auth/logout`: valida CSRF vinculado à sessão, revoga a sessão atual e limpa cookies.
- `POST /api/v1/auth/sessions/close-others`: encerra outras sessões preservando a atual.
- `POST /api/v1/admin/accounts/:userId/block` e `/unblock`: exigem sessão ativa, CSRF vinculado à sessão e justificativa; somente ADMIN/SUPER_ADMIN podem agir sobre CLIENT/PROVIDER.
- `GET /api/v1/admin/security/alerts`: consulta paginada de alertas, somente ADMIN/SUPER_ADMIN; não retorna digest HMAC ou identificadores brutos. Cursor é validado no filtro de prioridade e usa índice PostgreSQL dedicado.
- Middleware global exige Origin exato permitido e double-submit CSRF em POST/PUT/PATCH/DELETE. Rotas autenticadas verificam também o hash CSRF persistido.
- API privada exige `X-Internal-Api-Key`; o BFF preserva Origin e CSRF originais. CORS não é habilitado no bootstrap da API.

### Frontend

- Cliente de API com `credentials: include`, caminhos same-origin `/api/*` e handshake CSRF. Route Handler Next.js encaminha para NestJS com credencial interna.
- Provider React consulta `GET /auth/me` e mantém o estado de sessão entre rotas.
- Páginas/formulários de login e cadastro CLIENT/PROVIDER.
- Página inicial exibe usuário autenticado, logout e encerramento de outras sessões.
- A interface informa que verificação de e-mail e recuperação de senha estão desativadas.

## Critérios de conclusão

- [x] Endpoints de cadastro/login/sessão/logout/encerramento implementados.
- [x] Cadastro público restrito aos papéis CLIENT/PROVIDER.
- [x] Login permite conta com `emailVerifiedAt = null`.
- [x] Login genérico para credenciais inválidas e contas inexistentes.
- [x] Hash Argon2id, registro HMAC e penalidade/atraso conectados ao fluxo de login.
- [x] Cookies de sessão/CSRF com flags aprovadas.
- [x] Origin allowlist e autenticação interna BFF/API configuráveis por ambiente.
- [x] CSRF double-submit e verificação do hash vinculado à sessão.
- [x] Cliente web, provider de sessão, páginas e formulários implementados.
- [x] Interface permite logout e encerrar outras sessões.
- [x] Endpoints administrativos de bloqueio/desbloqueio com autorização por papel, justificativa obrigatória e auditoria transacional.
- [x] Consulta paginada de alertas restrita a ADMIN/SUPER_ADMIN, sem expor digest ou identificadores brutos.
- [x] Proxy BFF same-origin com allowlist explícita de rotas/métodos, limite 1 MiB, timeout 15s, forwarding seletivo de cabeçalhos, cadeia X-Forwarded-For condicional e Set-Cookie implementado.
- [x] API exige credencial interna em todas as requisições do bootstrap.
- [x] Testes unitários executados e aprovados na CI `46338549342`.
- [x] Testes PostgreSQL/Redis de integração executados e aprovados.
- [x] Jornadas E2E HTTP da API executadas com PostgreSQL real.
- [x] Build web/API, lint, typecheck e format:check executados e aprovados.
- [x] E2E real em navegador aprovado na CI #392 (`46338549342`; 3 testes Chromium).
- [ ] Revisão final integral do diff concluída.

## Testes criados

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Login de conta não verificada | Unitário/HTTP/PostgreSQL | APROVADO | `auth.service.spec.ts` |
| Endpoints administrativos exigem sessão, CSRF e justificativa | Unitário/HTTP/PostgreSQL | APROVADO | `account-admin.controller.spec.ts` |
| Consulta de alertas exige papel administrativo, pagina por prioridade e não retorna digest | Unitário/HTTP/PostgreSQL | APROVADO | `security-alert.controller.spec.ts`; `authentication-http.integration.spec.ts` |
| ADMIN/SUPER_ADMIN bloqueiam/desbloqueiam CLIENT/PROVIDER com auditoria e revogação; alvos administrativos são rejeitados | Integração/PostgreSQL/HTTP | APROVADO na CI #392 | `authentication-http.integration.spec.ts`; `authentication-persistence.integration.spec.ts` |
| Ator CLIENT não autorizado e repetição de bloqueio/desbloqueio (409) sem auditoria adicional | Integração/PostgreSQL/HTTP | APROVADO na CI #463 (`46341506887`) | `authentication-http.integration.spec.ts` |
| Login de conta bloqueada/desativada é negado mesmo com senha correta | Unitário | APROVADO | `auth.service.spec.ts` |
| Transições de estado revogam sessões e não restauram sessões no desbloqueio | Integração/PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts` |
| Conta inexistente usa Argon2 e resposta genérica | Unitário | APROVADO | `auth.service.spec.ts` |
| Credencial inválida aplica atraso; credencial correta não | Unitário/Integração | APROVADO | `auth.service.spec.ts` |
| Cadastro CLIENT/PROVIDER e bloqueio de papéis administrativos | Unitário/HTTP | APROVADO | `auth.controller.spec.ts` |
| Origin exato e CSRF ausente/divergente/duplicado | Unitário/HTTP | APROVADO | `auth-security.middleware.spec.ts` |
| Credencial interna obrigatória e comparação segura | Unitário/HTTP | APROVADO | `internal-api-auth.middleware.spec.ts` |
| BFF encaminha apenas cabeçalhos permitidos, cookies, Origin, CSRF e cadeia de IP | Unitário | APROVADO | `api-proxy.spec.ts` |
| API rejeita chamadas sem credencial interna | Integração HTTP | APROVADO | `authentication-http.integration.spec.ts` |
| Cliente web executa handshake CSRF e envia cookies/headers | Unitário | APROVADO | `auth-client.spec.ts` |
| Cadastro, login, sessão atual, logout e cookies via HTTP | E2E HTTP/PostgreSQL | APROVADO | `authentication-http.integration.spec.ts` |
| CSRF vinculado à sessão impede token forjado | E2E HTTP/PostgreSQL | APROVADO | `authentication-http.integration.spec.ts` |
| Encerrar outras sessões mantém a sessão atual | E2E HTTP/PostgreSQL | APROVADO | `authentication-http.integration.spec.ts` |
| Persistência de sucessos/falhas e login durante penalidade | Integração/PostgreSQL | APROVADO | `authentication-persistence.integration.spec.ts` |
| Desconexão do cliente durante atraso progressivo cancela espera e libera capacidade | Integração HTTP/PostgreSQL | APROVADO na CI #476 (`46344827939`) | `authentication-http.integration.spec.ts`; `progressive-login-delay.service.ts` |

## Limitações e pendências

- A CI #392 (`46338549342`) passou: 182 testes em 29 arquivos, migrations PostgreSQL, Prisma generate, format, lint, typecheck, build e 3 jornadas E2E. Inclui integração Redis do worker de retenção. A CI #476 (`46344827939`) validou a regressão de desconexão HTTP, com 185 testes em 29 arquivos, build e 3 jornadas E2E.
- O BFF e a autenticação interna da API estão implementados conforme ADR-0011. A rede privada/segmentação de acesso à API precisa ser validada no ambiente de implantação.
- O estado de conta, autorização ADMIN/SUPER_ADMIN, bloqueio/desbloqueio de CLIENT/PROVIDER e auditoria transacional estão implementados e validados por integração HTTP/PostgreSQL na CI #392 (`46338549342`), incluindo revogação de sessões e rejeição de alvo administrativo. A branch `fix/FEAT-003-remaining-validation-post-merge` ampliou a regressão para ator CLIENT não autorizado e transições repetidas; esses cenários passaram na CI #463 (`46341506887`), com 184 testes em 29 arquivos, build e 3 jornadas E2E. A CI #476 (`46344827939`) também passou com 185 testes em 29 arquivos, build e 3 jornadas E2E.
- A rotina de retenção/limpeza da auditoria está implementada e testada via BullMQ/Redis. Rotação/anti-reuso de sessão aguardam aprovação explícita de escopo (ADR-0014); testes de carga estão bloqueados até existir runtime representativo. A suíte E2E de autenticação no navegador foi aprovada na CI #392. Alteração de senha/e-mail e recuperação/verificação reais estão desativadas nesta entrega.
- A interface atual cobre a jornada inicial de autenticação; autorização/guards de operações de domínio devem ser integrados conforme os módulos protegidos forem implementados.
- Não existem endpoints reais de verificação de e-mail ou recuperação de senha.

## Evidências

Implementação principal na branch `feat/FEAT-003-authentication-session-abuse-protection`, integrada à `main` pela PR #24. A CI #392 (`46338549342`) passou com 182 testes e 3 jornadas E2E. A Feature permanece IN_PROGRESS; os ajustes complementares seguem em `fix/FEAT-003-remaining-validation-post-merge`.


## Testes E2E com Playwright

- [x] Aprovada adoção de Playwright para testes reais de navegador.
- [x] Configurado projeto Chromium com execução isolada, trace, screenshot e vídeo em falhas.
- [x] Criada suíte E2E para cadastro de cliente, login com e-mail não verificado, cookie de sessão HttpOnly, logout, rejeição de credenciais inválidas, persistência de sessão e revogação de uma segunda sessão autenticada.
- [x] CI #392 (`46338549342`): 3 jornadas E2E passaram em Chromium com 2 workers.

Execução local: `pnpm test:e2e`. O comando inicia API e Next.js; requer PostgreSQL migrado e variáveis de ambiente de teste. O workflow instala Chromium e executa a suíte após build. As credenciais e chaves definidas no Playwright são exclusivas de ambiente de teste e não devem ser reutilizadas em produção. A CI #392 também aprovou migrations PostgreSQL, Prisma generate, format, lint, typecheck, 182 testes unitários/integração em 29 arquivos, build e as 3 jornadas E2E.


## Checkpoint de entrega parcial — 2026-11-30

- Estado: IN_PROGRESS; a Task está implementada e integrada à jornada, mas a conclusão da Feature depende da revisão global e dos itens operacionais registrados em FEAT-003.
- CI #392 (`46338549342`): sucesso em migrations, Prisma generate, format, lint, typecheck, 182 testes/29 arquivos, build e 3 jornadas Playwright Chromium.
- Jornadas cobertas: cadastro de CLIENT, login com e-mail não verificado, cookie HttpOnly, rejeição de credenciais inválidas, persistência após reload, logout e revogação de outra sessão autenticada.
- Regra aprovada preservada: `emailVerifiedAt = null` não bloqueia login/uso autorizado; verificação e recuperação reais continuam desativadas.
- Pendências relacionadas: validação de proxy/ingress real, revisão completa de segurança/diff e validações operacionais descritas no registro da FEAT-003. Não marcar a Feature como DONE até fechar os critérios integrados.


### Regressão adicional — autorização administrativa

A suíte de integração HTTP/PostgreSQL já cobre o caminho positivo de bloqueio/desbloqueio por ADMIN/SUPER_ADMIN, auditoria, revogação de sessões, rejeição de login enquanto bloqueado, não restauração de sessões após desbloqueio e rejeição de alvo administrativo (CI #392). Na branch `fix/FEAT-003-remaining-validation-post-merge`, foram acrescentados cenários para ator CLIENT sem permissão e transições repetidas inválidas (409). **Esses cenários adicionais passaram na CI #463 (`46341506887`).**


### Regressão adicional — cancelamento por desconexão HTTP

A integração HTTP/PostgreSQL agora cobre a desconexão do cliente durante uma espera de atraso progressivo: o teste aguarda uma posição pendente real, destrói a conexão e verifica a liberação da capacidade. O cenário passou na CI #476 (`46344827939`), junto com migrations PostgreSQL, Prettier, ESLint, typecheck, 185 testes em 29 arquivos, build e 3 jornadas E2E Chromium. O teste de carga em runtime representativo permanece pendente.


## Regressão — navegação após autenticação (2026-11-30)

- **Branch:** `fix/authentication-role-based-navigation`
- **Comportamento corrigido:** após autenticação válida, contas CLIENT e PROVIDER são encaminhadas para `/requests`, que apresenta a experiência correspondente ao papel (Minhas solicitações para CLIENT; Solicitações disponíveis para PROVIDER). Contas administrativas permanecem na página inicial, pois `/requests` é uma área exclusiva de CLIENT/PROVIDER.
- **Sessão já autenticada:** acessar `/login` redireciona para a área adequada, sem exibir novamente o formulário.
- **Logout:** após revogar a sessão no backend e limpar o estado de autenticação, o navegador é direcionado a `/login`. Se a chamada de logout falhar, a navegação não ocorre e o erro permanece visível no fluxo chamador.
- **Rota protegida:** acesso anônimo direto a `/requests` continua redirecionando para `/login`.
- **Cobertura E2E adicionada/ajustada em `e2e/auth.spec.ts`:**
  - cadastro/login CLIENT e destino `/requests` com conteúdo de cliente;
  - cadastro/login PROVIDER e destino `/requests` com conteúdo de oportunidades;
  - visita autenticada a `/login` e redirecionamento;
  - logout e destino `/login`, verificando remoção do cookie de sessão;
  - acesso anônimo direto à rota protegida;
  - persistência da sessão e revogação de sessão secundária, adaptados ao novo destino.
- **Validação:** código e testes atualizados no GitHub. Execução local indisponível neste fluxo remoto; os cenários E2E dependem da CI da PR. Não declarar aprovação antes da execução correspondente ao SHA final.

### Diagnóstico da CI da PR #43 — regressões nos helpers E2E

- Execução #878, run 46536102886, SHA 79fdf3437d0c11787531a2e22fda7324faa86947.
- Migrations, geração do Prisma Client, Prettier, ESLint, typecheck, testes, build, validação/build Docker e smoke test passaram.
- A etapa E2E executou 9 testes e falhou em 5. A causa comum foi a expectativa antiga de que o login exibiria o heading 'Você entrou com sucesso.'; o comportamento aprovado agora é redirecionar CLIENT/PROVIDER diretamente para /requests.
- A suíte de autenticação também verificava um link 'Entrar' após logout, embora a tela de login renderize o formulário com heading e campos.
- Corrigidos os helpers de login em e2e/payments.spec.ts, e2e/provider-profiles.spec.ts e e2e/service-requests.spec.ts para aguardar /requests e validar o conteúdo correspondente ao papel. Em e2e/auth.spec.ts, a verificação pós-logout agora valida o heading e os campos do formulário.
- Os padrões reutilizáveis para esse tipo de regressão foram consolidados em docs/11-development-guidelines.md e docs/08-testing-and-ci.md.
- Estado: correções publicadas na branch da PR; aguardando nova execução E2E da CI. Não considerar a PR aprovada até todos os cenários passarem no SHA final.


### Diagnóstico da CI #891 — cadastro de prestador

- Execução #891, run 46537397977, SHA `56565cc5662879884a9257a440d90809327a1681`.
- Migrations, Prisma generate, Prettier, ESLint, typecheck, testes, build, validação/build Docker e smoke test passaram.
- O E2E executou 9 testes: 8 passaram e 1 falhou. O único cenário com falha foi `e2e/provider-registration.spec.ts`, que ainda esperava o heading legado `Você entrou com sucesso.`.
- Atualizado o cenário para validar a resposta HTTP do login, o papel/email retornados, o redirecionamento para `/requests` e o heading `Solicitações disponíveis` da área PROVIDER.
- Estado: correção publicada na branch; aguardar a CI correspondente ao novo SHA para confirmar a aprovação integral. Não considerar a PR aprovada antes disso.
