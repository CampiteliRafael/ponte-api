# ADR-0008 — Autenticação por e-mail, senha e sessão via cookie

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

A aplicação precisa identificar usuários e proteger recursos e operações conforme seus papéis e permissões. A autenticação deve funcionar entre a aplicação web Next.js e a API NestJS, mantendo a validação de identidade e autorização no servidor.

## Alternativas consideradas

- Autenticação baseada em sessão mantida pelo servidor e cookie protegido.
- Autenticação baseada em tokens armazenados pelo cliente.
- Delegação da identidade a um provedor externo.

## Decisão

Adotar cadastro e login com **e-mail e senha**, com as seguintes responsabilidades:

- O Next.js implementará as interfaces de cadastro, login e estado de autenticação.
- O NestJS será responsável por autenticar credenciais, validar sessões e aplicar autorização em cada operação protegida.
- Senhas serão armazenadas somente como hashes Argon2id, gerados no backend NestJS. Os parâmetros exatos de memória, iterações e paralelismo serão definidos e revisados durante a implementação, conforme recomendações de segurança vigentes (ADR-0012).
- A sessão será identificada por cookie com atributos **HttpOnly**, **Secure** e **SameSite**.
- A sessão expirará após **30 minutos de inatividade**.
- A duração máxima absoluta será de **24 horas (1 dia)** a partir da criação da sessão, mesmo que haja atividade contínua.
- A expiração por inatividade poderá ser renovada enquanto houver atividade válida, sem ultrapassar o limite absoluto de 24 horas.
- O backend aplicará proteção CSRF baseada em token associado à sessão, exigido nas requisições que alteram estado.
- O backend também validará o cabeçalho `Origin` contra uma lista explícita de origens autorizadas.
- O backend limitará tentativas de autenticação conforme a política progressiva aprovada no ADR-0013. Penalidades automáticas por falhas inválidas não rejeitam antecipadamente credenciais corretas; controles independentes de admissão e bloqueios administrativos continuam aplicáveis.
- Os atributos `SameSite`, `HttpOnly` e `Secure` serão camadas complementares, não substitutos do token CSRF.
- A interface não será fonte de autoridade para permissões. Toda autorização será aplicada no backend.
- A verificação de endereço de e-mail não terá fluxo operacional ativo no MVP: será apresentada somente como simulação. Não enviar e-mails, não disponibilizar links/tokens ao usuário e não habilitar confirmação real do endereço nesta entrega.
- A ausência de verificação de e-mail não restringe cadastro, autenticação, acesso à conta ou uso das funcionalidades da plataforma. Contas com `emailVerifiedAt = null` são elegíveis ao login e seguem as permissões normais de seu papel e estado administrativo; a simulação não altera esse campo.
- A recuperação de senha permanecerá desativada como operação real e será apresentada somente como simulação. Não enviar e-mails, não disponibilizar links/tokens ao usuário e não permitir redefinição real por esse fluxo nesta entrega.
- A simulação não deverá criar mecanismo local de entrega de links, endpoint de depuração, resposta pública com token ou exposição de token em logs. Integração com provedor de e-mail e ativação dos fluxos reais ficam fora desta entrega e exigirão decisão futura.
- A política de invalidação e gerenciamento de sessões será a definida no ADR-0014: logout invalida somente a sessão atual; eventos relevantes de segurança e estado da conta invalidam todas as sessões; o usuário pode encerrar as demais sessões manualmente.
- O identificador de sessão será novo após autenticação bem-sucedida, sem reutilização de identificadores anteriores.

## Consequências

### Benefícios
- Credenciais de sessão não ficam diretamente acessíveis ao JavaScript da aplicação web.
- A API mantém a responsabilidade central por identidade e autorização.
- A solução é compatível com a separação aprovada entre Next.js e NestJS.
- A proteção contra requisições forjadas não depende somente dos atributos do cookie.

### Decisões ainda pendentes
Esta ADR não define:
- Nome, domínio e path do cookie, além dos detalhes técnicos da renovação do identificador da sessão.
- Estratégia de comunicação Next.js ↔ NestJS (proxy/BFF ou comunicação direta).
- Parâmetros operacionais do Argon2id para hash de senha (algoritmo definido no ADR-0012).
- Qualquer futura ativação operacional da verificação/recuperação, incluindo entrega de links, tokens, validade, endpoints e controles de abuso, dependerá de aprovação explícita.
- Detalhes operacionais ainda pendentes da limitação progressiva: limite de admissão/concorrência do login, parâmetros Argon2id, tratamento de IPv4/IPv6, proxies confiáveis, HMAC/rotação, retenção, indisponibilidade do armazenamento e limites de verificação/recuperação (ADR-0013).
- Política geral de invalidação e gerenciamento de sessões definida no ADR-0014; detalhes técnicos de revogação, encerramento de outras sessões, rotação do identificador e limpeza permanecem pendentes.
- Estratégia de comunicação Next.js ↔ NestJS (proxy/BFF ou comunicação direta).

Esses detalhes deverão ser definidos antes ou durante o planejamento técnico da implementação, sem alterar regras de negócio sem aprovação.

## Revisão

Revisar esta decisão se requisitos de segurança, implantação ou integração demonstrarem que a estratégia escolhida não atende adequadamente à aplicação.

## Complemento aprovado — 2026-11-28

### Cookie
- `HttpOnly`: habilitado.
- `SameSite=Lax`.
- `Path=/`.
- Atributo `Domain`: omitido.
- `Secure`: habilitado em produção/HTTPS; desabilitado somente no desenvolvimento local servido por HTTP.
- O backend mantém os limites de 30 minutos de inatividade e 24 horas de duração absoluta.

### Verificação e recuperação
- Token de verificação de e-mail válido por 24 horas.
- Token de recuperação de senha válido por 30 minutos.
- Ambos de uso único; invalidados após uso. Um novo token invalida o anterior do mesmo fluxo.
- Armazenar somente hash/representação protegida do token.
- Nenhum link/token será disponibilizado ao usuário ou por mecanismo de desenvolvimento nesta entrega. Os fluxos são exclusivamente demonstrativos e não alteram o estado real de verificação da conta nem a senha.
- Envio real por provedor de e-mail permanece fora do MVP.

Os detalhes operacionais acima substituem as pendências correspondentes descritas anteriormente nesta ADR. Parâmetros Argon2id, limpeza/rotação técnica de sessões e limites específicos contra abuso ainda serão definidos na implementação.


## Complemento aprovado — 2026-11-29

A limitação progressiva de tentativas segue os parâmetros e o comportamento definidos no ADR-0013: chaves independentes por conta e IP, progressão em janela móvel de 15 minutos, níveis de 1/5/15/30/60/120 minutos e reinício após 24 horas sem falhas.

Conforme alternativa B aprovada, uma penalidade automática não impede a verificação de credenciais corretas nem, isoladamente, impede a criação de sessão. Bloqueios administrativos e demais restrições independentes continuam impedindo autenticação conforme suas próprias regras. A implementação deverá proteger o custo de verificação Argon2id por controles de admissão/concorrência independentes, ainda pendentes de calibração.


## Complemento aprovado — CSRF e Origins — 2026-11-29

- Cookie de sessão: `ponte_session`.
- Cookie CSRF: `ponte_csrf`, acessível ao JavaScript, SameSite=Lax, Path=/, sem Domain e Secure em produção/HTTPS.
- Cabeçalho CSRF: `X-CSRF-Token`.
- Endpoint de obtenção/renovação: `GET /api/v1/auth/csrf`. Antes do login, o endpoint emite token para o fluxo pré-autenticação; com sessão ativa, rotaciona o token e atualiza seu hash persistido.
- Toda requisição POST/PUT/PATCH/DELETE exige Origin exato na allowlist e correspondência entre cookie CSRF e cabeçalho. Nas rotas autenticadas, o token também deve corresponder ao hash CSRF associado à sessão.
- A allowlist é configurada por ambiente na variável `AUTH_ALLOWED_ORIGINS`, separada por vírgulas, contendo somente origens exatas sem caminho. A ausência de configuração não autoriza operações mutáveis.
- CORS usa a mesma allowlist e credenciais habilitadas.
- Endpoints: `POST /api/v1/auth/register`, `GET /api/v1/auth/csrf`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` e `POST /api/v1/auth/sessions/close-others`.
- Cookie de sessão HttpOnly; cookie CSRF legível pelo frontend. Ambos usam SameSite=Lax, Path=/ e sem Domain. Secure é habilitado em produção/HTTPS.


## Estado da implementação — 2026-11-29

O complemento aprovado de Origins/CSRF foi implementado parcialmente na branch FEAT-003: middleware global, CORS com credenciais, allowlist por `AUTH_ALLOWED_ORIGINS`, cookies `ponte_session`/`ponte_csrf`, cabeçalho `X-CSRF-Token` e endpoint `GET /api/v1/auth/csrf`. O backend também expõe cadastro, login, sessão atual, logout e encerramento de outras sessões. Testes unitários e integração foram adicionados, mas ainda não executados. A validação E2E e a integração da interface Next.js permanecem pendentes.
