# Padrões e Documentação da API

> Status: convenções da API e contratos das rotas efetivamente implementadas, incluindo autenticação, solicitações, propostas, contratações e perfis de prestadores. Itens ainda não implementados permanecem identificados como planejados.

## 1. Objetivo

Definir padrões consistentes para contratos HTTP, validação, autenticação, autorização, erros e documentação. A especificação executável (preferencialmente OpenAPI) deverá acompanhar a implementação e ser a fonte oficial dos contratos públicos.

## 2. Convenções HTTP

- Utilizar JSON como formato padrão de entrada e saída.
- Utilizar métodos HTTP de acordo com a semântica da operação.
- Utilizar códigos HTTP apropriados para sucesso, criação, validação, autenticação, autorização, conflito e falha interna.
- Rotas devem representar recursos e utilizar nomes consistentes.
- Datas devem usar ISO 8601 com fuso explícito.
- Valores monetários devem ser representados em centavos inteiros e moeda explícita; evitar ponto flutuante para cálculos financeiros.
- Não expor entidades internas ou dados sensíveis diretamente.

## 2.1. Verificação técnica de persistência

A API disponibiliza `GET /api/v1/health/database` para verificar a conectividade real com PostgreSQL por meio do Prisma. O endpoint executa somente a consulta estática `SELECT 1`, sem ler ou alterar dados de negócio.

- Sucesso: HTTP 200 com `{ "service": "ponte-servicos-api", "status": "ok", "database": "ok" }`.
- Falha na consulta: HTTP 503 com mensagem genérica `Database unavailable`.
- A resposta nunca inclui URL de conexão, credenciais, SQL, stack trace ou mensagem original do driver.
- Trata-se de uma verificação operacional da API interna; não substitui autenticação/autorização dos recursos de negócio nem deve ser exposta publicamente fora da topologia aprovada.

## 3. Validação

- Validar todos os dados recebidos no backend, mesmo que o frontend já valide.
- Rejeitar campos e combinações inválidas conforme o contrato definido.
- Validar formato, tamanho, limites, enumerações e relações entre campos.
- Não confiar em identificadores enviados pelo cliente para determinar propriedade ou permissão.
- Retornar erros de validação previsíveis e associados aos campos quando aplicável.

## 4. Autenticação e autorização

Estratégia aprovada: cadastro/login por e-mail e senha e sessão identificada por cookie `HttpOnly`, `SameSite=Lax`, `Path=/`, sem atributo `Domain` e com `Secure` habilitado em produção/HTTPS (desabilitado somente no desenvolvimento local por HTTP). A sessão expira após 30 minutos de inatividade, respeitando duração absoluta máxima de 24 horas. O NestJS autentica credenciais, valida sessões e executa autorização; o Next.js apresenta as interfaces de autenticação. A política de invalidação está definida no ADR-0014. A implementação técnica da revogação e os endpoints concretos ainda serão desenvolvidos.

- Endpoints privados exigem sessão válida; operações mutáveis também exigem CSRF vinculado à sessão e Origin permitido.
- A autorização é aplicada no backend em cada operação e recurso. Os endpoints administrativos desta Feature permitem ADMIN/SUPER_ADMIN bloquear ou desbloquear somente CLIENT/PROVIDER, com justificativa obrigatória e auditoria transacional.
- Verificar o papel do usuário e a relação de propriedade/participação com o recurso.
- A interface pode ocultar ações, mas isso nunca substitui autorização no servidor.
- Credenciais e tokens nunca devem aparecer em respostas, logs ou mensagens de erro.

## 4.1. Endpoints de autenticação e administração implementados

Todos os caminhos abaixo são acessados pelo navegador por meio do BFF same-origin `/api/*`; a API NestJS permanece privada e exige a credencial interna do BFF.

| Método | Caminho na API | Acesso | Comportamento |
|---|---|---|---|
| POST | `/api/v1/auth/register` | Público + CSRF | Cria conta CLIENT ou PROVIDER; papéis administrativos são rejeitados. |
| GET | `/api/v1/auth/csrf` | Público/sessão | Obtém ou renova token CSRF. |
| POST | `/api/v1/auth/login` | Público + CSRF | Autentica e cria sessão persistida. |
| GET | `/api/v1/auth/me` | Sessão | Retorna a conta autenticada e renova o prazo ocioso. |
| POST | `/api/v1/auth/logout` | Sessão + CSRF | Revoga a sessão atual. |
| POST | `/api/v1/auth/sessions/close-others` | Sessão + CSRF | Revoga outras sessões da conta. |
| POST | `/api/v1/admin/accounts/:userId/block` | ADMIN/SUPER_ADMIN + CSRF | Bloqueia CLIENT/PROVIDER, revoga sessões e registra justificativa/auditoria. |
| POST | `/api/v1/admin/accounts/:userId/unblock` | ADMIN/SUPER_ADMIN + CSRF | Desbloqueia CLIENT/PROVIDER; sessões antigas não são restauradas. |
| GET | `/api/v1/admin/security/alerts` | ADMIN/SUPER_ADMIN | Consulta alertas paginados, sem expor digest HMAC ou IP/e-mail bruto. |

A consulta de alertas aceita `limit` (padrão 50, máximo 100), `cursor` (UUID do último alerta recebido) e `priority` (`STANDARD` ou `HIGH`). A resposta contém `alerts` e `nextCursor`; os itens incluem tipo da identidade, tipo/prioridade do alerta, quantidade de falhas e limites temporais, mas não incluem digest/versionamento HMAC. O cursor é vinculado ao filtro de prioridade aplicado.

O BFF mantém allowlist explícita de caminhos e métodos; rotas novas não ficam acessíveis automaticamente. Os testes foram criados, mas a execução integrada permanece pendente.
## 4.2. Solicitações de serviço (FEAT-004)

Todas as rotas abaixo são acessadas pelo navegador via BFF same-origin `/api/*`; o NestJS valida a sessão, papel, propriedade, filtros e transições. Respostas de listagem e detalhe usam `Cache-Control: no-store`.

| Método | Caminho na API | Acesso | Comportamento |
|---|---|---|---|
| POST | `/api/v1/service-requests` | CLIENT + sessão + CSRF | Cria solicitação OPEN via multipart/form-data; validade de sete dias calculada no servidor. Aceita até três anexos JPG/PNG/WEBP/PDF de até 5 MB cada. |
| GET | `/api/v1/service-requests` | CLIENT/PROVIDER + sessão | CLIENT lista somente as próprias; PROVIDER lista somente OPEN. Paginação padrão 20/máximo 100. |
| GET | `/api/v1/service-requests/:requestId` | CLIENT proprietário / PROVIDER para OPEN | Consulta detalhes sem expor `clientId` ou endereço completo. |
| POST | `/api/v1/service-requests/:requestId/cancel` | CLIENT proprietário + sessão + CSRF | Cancela solicitação OPEN antes da contratação, preservando registro. |
| GET | `/api/v1/service-requests/:requestId/attachments/:attachmentId` | CLIENT proprietário / PROVIDER enquanto OPEN ou prestador contratado | Download privado com `Content-Disposition: attachment`, `no-store` e validação de participação. |

Filtros de descoberta PROVIDER: `category`, `mode`, `city` e `state`. O backend rejeita enums e paginação inválidos. Anexos têm MIME e assinatura do arquivo validados, nome sanitizado e conteúdo armazenado em BYTEA; o endpoint de download nunca é público. `IN_PERSON` exige cidade e estado; `REMOTE` permite ausência de localização. O status EXPIRED é aplicado pelo worker e reconciliado em consultas. Não há endpoint de edição ou exclusão definitiva nesta entrega.

## 4.3. Propostas e criação da contratação (FEAT-004)

| Método | Caminho na API | Acesso | Comportamento |
|---|---|---|---|
| POST | `/api/v1/service-requests/:requestId/proposals` | PROVIDER + sessão + CSRF | Cria proposta PENDING para solicitação OPEN e não expirada. Recebe `amountCents` inteiro, descrição, prazo estimado e observações opcionais. |
| GET | `/api/v1/service-requests/:requestId/proposals` | CLIENT proprietário + sessão | Lista propostas recebidas e versões anteriores, sem expor e-mail ou identificador privado do prestador. |
| GET | `/api/v1/proposals/mine` | PROVIDER + sessão | Lista somente as propostas do prestador autenticado e os dados resumidos das solicitações. |
| PATCH | `/api/v1/proposals/:proposalId` | PROVIDER autor + sessão + CSRF | Edita somente proposta PENDING ligada a solicitação OPEN; grava snapshot da versão anterior na mesma transação. |
| POST | `/api/v1/proposals/:proposalId/withdraw` | PROVIDER autor + sessão + CSRF | Retira proposta PENDING. Uma nova proposta poderá ser criada enquanto a solicitação continuar OPEN. |
| POST | `/api/v1/proposals/:proposalId/reject` | CLIENT proprietário + sessão + CSRF | Recusa proposta PENDING de solicitação própria. |
| POST | `/api/v1/proposals/:proposalId/accept` | CLIENT proprietário + sessão + CSRF | Aceite transacional: proposta ACCEPTED, demais PENDING REJECTED, solicitação CONTRACTED e contrato AWAITING_INITIAL_PAYMENT com prazo inicial de 24 horas. |

O valor é enviado e persistido em centavos inteiros; o backend rejeita valores não inteiros, não positivos ou fora da capacidade do tipo PostgreSQL. Índice único parcial impede mais de uma proposta PENDING/ACCEPTED por par solicitação/prestador. Todas as operações mutáveis verificam CSRF e autorização no NestJS; o BFF mantém allowlist explícita de rotas e métodos.

A aceitação bloqueia a linha da solicitação com `SELECT ... FOR UPDATE`, valida novamente o estado dentro da transação e cria o contrato na mesma transação. O endpoint não inicia cobrança nem confirma pagamento. O contrato apenas registra o estado inicial e o deadline de 24 horas para a Feature de pagamentos.

## 4.4. Perfil público e busca de prestadores (FEAT-006)

Todas as rotas são acessadas pelo navegador exclusivamente via BFF same-origin `/api/*`. A API valida sessão, papel e estado da conta em cada operação.

| Método | Caminho na API | Acesso | Comportamento |
|---|---|---|---|
| GET | `/api/v1/providers` | CLIENT + sessão | Busca perfis públicos ativos; filtros opcionais `name`, `category`, `city`, `state`, `mode`; paginação padrão 20/máximo 100. |
| GET | `/api/v1/providers/:profileId` | CLIENT + sessão | Consulta somente o resumo público de um prestador ativo. |
| GET | `/api/v1/providers/me` | PROVIDER + sessão | Consulta o próprio perfil, estado de visibilidade e histórico recente de auditoria. |
| PATCH | `/api/v1/providers/me` | PROVIDER + sessão + CSRF | Atualiza dados profissionais, contato opcional, localização, categorias e modalidades; registra auditoria. |
| POST | `/api/v1/providers/me/deactivate` | PROVIDER + sessão + CSRF | Desativa o perfil público e registra auditoria. |
| POST | `/api/v1/providers/me/activate` | PROVIDER + sessão + CSRF | Reativa o perfil público e registra auditoria. |

A busca combina os filtros informados com AND, usa correspondência parcial sem diferenciar maiúsculas/minúsculas para nome profissional e igualdade sem diferenciar maiúsculas/minúsculas para cidade/estado. Categoria e modalidade verificam pertencimento às listas do perfil. A ordenação padrão é por nome profissional e ID; a paginação é aplicada no backend. Resultados públicos não incluem e-mail, nome civil, telefone, identificador interno da conta ou dados de autenticação. O identificador exposto nas rotas de consulta é o UUID do perfil profissional, não o UUID do usuário.

O perfil somente aparece na busca quando a conta está ACTIVE e o perfil está ativo. A desativação não altera propostas nem contratações existentes, mas impede novas propostas; o backend valida a condição mesmo que a interface seja contornada. O histórico de alterações/ativação/desativação é persistido em `provider_profile_audits`.

## 4.5. Rotas da interface web e controle de acesso

O navegador navega pelas rotas Next.js abaixo; isso é independente dos caminhos internos da API:

| Rota web | Perfil permitido | Comportamento |
|---|---|---|
| `/login`, `/register` | Público | Autenticação e cadastro. |
| `/requests` | CLIENT e PROVIDER | Cliente gerencia suas solicitações; prestador consulta oportunidades abertas. |
| `/proposals` | PROVIDER | Consulta e gerencia propostas próprias. |
| `/contracts` | CLIENT e PROVIDER participantes | Consulta contratações das quais participa. |
| `/providers`, `/providers/:profileId` | CLIENT | Busca e consulta perfis públicos ativos. |
| `/profile` | PROVIDER | Edita e ativa/desativa o próprio perfil público. |

As rotas protegidas redirecionam para `/login` quando não existe sessão. Quando o papel não é compatível, redirecionam para `/`. CLIENT e PROVIDER podem acessar `/requests` e `/contracts`; somente PROVIDER acessa `/proposals` e `/profile`; somente CLIENT acessa `/providers` e `/providers/:profileId`. O redirecionamento é uma conveniência de navegação e não substitui autorização: o NestJS valida sessão, papel, estado e participação em todas as rotas protegidas. O BFF permite somente os caminhos/métodos explicitamente listados ou reconhecidos por padrões validados; novas rotas de domínio exigem atualização da allowlist.

## 5. Comunicação web por BFF

O navegador acessará exclusivamente o Next.js, que atuará como BFF/Proxy e encaminhará requisições server-to-server à API NestJS, conforme ADR-0011. A API NestJS permanecerá privada na rede interna no MVP, protegida também por credencial compartilhada configurada em variável de ambiente no servidor. O BFF não será uma segunda camada de regras de negócio ou autorização: o NestJS continuará validando sessão, permissões, dados, CSRF e operações.

O BFF deverá encaminhar explicitamente somente os elementos necessários, incluindo cookie de sessão, `Origin` original e cabeçalho CSRF; deverá repassar `Set-Cookie` quando aplicável, não confiar em cabeçalhos de identidade enviados pelo navegador e não encaminhar indiscriminadamente cabeçalhos hop-by-hop. O timeout padrão de chamadas Next.js → NestJS é de 15 segundos e o limite geral do corpo é de 1 MB. A criação multipart de solicitações tem exceção explícita de 16 MB no BFF, limitada a três anexos de até 5 MB cada pelo interceptor e pela validação de domínio. Operações mutáveis não deverão ser repetidas automaticamente após timeout. CORS deverá refletir o acesso same-origin do navegador ao Next.js, sem expor a API privada.

## 6. Formato de erro

O formato final será consolidado na especificação OpenAPI. Como padrão conceitual, erros devem conter:
- Código estável para tratamento pelo cliente.
- Mensagem segura e compreensível.
- Detalhes de validação, quando aplicável.
- Identificador de correlação para suporte, quando disponível.

Não incluir stack traces, SQL, tokens, dados pessoais desnecessários ou detalhes internos de infraestrutura.

## 7. Idempotência e concorrência

Operações críticas, especialmente criação de tentativa de pagamento e processamento de eventos, devem impedir duplicidade. A estratégia (chave de idempotência, restrição única, transação ou combinação) será especificada no contrato e no modelo de dados.

Conflitos de atualização devem ser detectados e respondidos de forma consistente; não sobrescrever silenciosamente alterações concorrentes.

## 8. Paginação e filtros

Listagens devem possuir paginação limitada, ordenação previsível e filtros permitidos explicitamente. O backend deve impor limites máximos e validar os parâmetros. Não aceitar campos arbitrários de ordenação.

## 9. Grupos de recursos previstos

A documentação OpenAPI deverá organizar os endpoints por domínio:
- Autenticação e sessão.
- Usuários e perfis.
- Solicitações.
- Propostas.
- Contratações e execução.
- Pagamentos e tentativas.
- Ocorrências e mensagens.
- Notificações.
- Administração.
- Auditoria (somente operações autorizadas).

Os caminhos, métodos, schemas e códigos de resposta serão preenchidos a partir das rotas realmente implementadas, não de suposições.

## 10. Integração Juntos Se Faz

A API interna não deve expor diretamente o contrato do provedor. O backend traduz o contrato interno para a API externa e normaliza as respostas.

- Base URL Staging: `https://www.juntosefaz.com.br/gateway/api/v1`.
- Autenticação externa: Bearer Token mantido exclusivamente no backend.
- Toda resposta deve preservar a identificação `environment: "staging"` e `simulated: true`, quando presentes.
- O histórico local é persistido pela aplicação, pois o Staging não persiste os pagamentos.
- A documentação não pode afirmar que aprovação simulada é pagamento real.
- Recursos de webhook e reembolso não serão descritos como funcionais sem evidência de comportamento externo real.

## 11. Atualização da especificação

Toda alteração de endpoint deve atualizar a especificação OpenAPI, exemplos e testes de contrato no mesmo ciclo. A documentação deve refletir a versão implementada. Endpoints planejados devem ser identificados como planejados, nunca apresentados como disponíveis.

## 12. Decisões complementares aprovadas para o MVP

- API REST com JSON, prefixo `/api/v1`, documentada com Swagger/OpenAPI.
- O NestJS é a autoridade para DTOs e validação. Propriedades não permitidas devem ser rejeitadas. Validação no Next.js é somente antecipada.
- Rate limiting geral: 100 requisições por minuto por IP, com HTTP 429 ao exceder. Rotas de autenticação, verificação e recuperação mantêm seus controles específicos.
- Paginação processada no backend: padrão de 20 registros e máximo de 100 por página. Filtros, ordenação permitida e autorização são aplicados antes da paginação.
- Timeout padrão do BFF para chamadas ao NestJS: 15 segundos.
- Limite geral do corpo: 1 MB. Uploads de arquivos/anexos não estão cobertos por exceção implícita; terão política específica quando o módulo for implementado.
- Erros devem usar códigos HTTP apropriados e formato estruturado. O BFF preserva status relevantes; detalhes internos, stack traces e consultas SQL não podem ser expostos.
- Requisições mutáveis (POST, PUT, PATCH e DELETE) exigem token CSRF associado à sessão e `Origin` correspondente a allowlist explícita por ambiente, sem curingas. Ausência de `Origin` ou origem não autorizada é rejeitada, sem fallback para `Referer`. O BFF preserva o `Origin` original e o cabeçalho CSRF no encaminhamento.
- O token CSRF permanece válido durante a sessão; nova sessão recebe token novo e logout/revogação invalida o anterior. Endpoint de obtenção e nome do cabeçalho serão definidos durante a implementação.
- O navegador chama somente o BFF Next.js. A API NestJS é privada no MVP e recebe chamadas server-to-server autenticadas por credencial interna.

Os detalhes exatos dos schemas OpenAPI, DTOs, cabeçalhos, endpoints e limites específicos de anexos serão definidos junto à implementação. Esta seção não declara endpoints implementados.

## 13. Contratações e pagamentos — FEAT-005

As rotas abaixo são expostas ao navegador exclusivamente pelo BFF Next.js e executadas no NestJS. Todas as rotas exigem sessão válida; operações mutáveis também exigem CSRF e Origin autorizado.

| Método | Rota | Autorização | Comportamento |
|---|---|---|---|
| GET | /api/v1/contracts/mine | CLIENT/PROVIDER participante + sessão | Lista somente as contratações em que o usuário é cliente ou prestador; inclui etapas e histórico de tentativas. |
| POST | /api/v1/contracts/:contractId/service-completed | PROVIDER participante + sessão + CSRF | Registra conclusão somente quando a contratação está IN_PROGRESS; cria pagamento FINAL e prazo de 24 horas. |
| POST | /api/v1/contracts/:contractId/payments/:stage/attempts | CLIENT proprietário + sessão + CSRF | Cria tentativa INITIAL ou FINAL com método PIX/CARD, depois de validar estado, prazo e ausência de tentativa ativa. |
| POST | /api/v1/payments/:paymentId/attempts/:attemptId/simulate-approval | CLIENT proprietário + sessão + CSRF | Executa a ação de aprovação simulada do Staging; a resposta precisa identificar environment=staging e simulated=true. |
| POST | /api/v1/payments/:paymentId/attempts/:attemptId/simulate-decline | CLIENT proprietário + sessão + CSRF | Executa a ação de recusa simulada do Staging; preserva a tentativa e permite nova tentativa. |

### Contrato interno e regras

- A API recebe somente o método de pagamento; não recebe nem persiste dados de cartão.
- O valor é calculado no backend em centavos inteiros. INITIAL = floor(total / 2); FINAL = total - INITIAL.
- Uma etapa possui um Payment e histórico de PaymentAttempt. O índice único parcial no PostgreSQL impede duas tentativas PENDING/PROCESSING para o mesmo pagamento.
- Uma resposta de criação pending não autoriza execução. Somente uma resposta validada approved do Staging, com simulated=true, avança o fluxo demonstrativo.
- A interface nunca envia um estado financeiro para o backend. A ação de simulação chama o endpoint do gateway no servidor.
- Falhas/recusas permanecem no histórico; nova tentativa reutiliza o Payment da mesma etapa e gera outro PaymentAttempt.
- A aprovação INITIAL move o contrato para IN_PROGRESS. A conclusão pelo prestador cria o pagamento FINAL. A aprovação FINAL move o contrato para PAID.
- O worker processa prazos vencidos. O INITIAL é cancelado somente após a ação de cancelamento do Staging ser validada quando existe tentativa externa; a solicitação é reaberta apenas se ainda estiver dentro dos sete dias originais.
- O vencimento do FINAL registra um marcador de lembrete e mantém contrato/pagamento pendentes, sem cancelamento automático; o cliente continua podendo iniciar o pagamento do saldo após o prazo.
- Não há endpoint de webhook implementado: a documentação do gateway não comprova entrega automática, assinatura ou retry.
- O histórico e as referências técnicas são persistidos no PostgreSQL local; listagem/consulta externa do Staging não é fonte de reconciliação porque o ambiente não persiste recursos.


## Notificações internas (FEAT-007)

Todas as rotas abaixo são same-origin via BFF e exigem sessão válida. Operações mutáveis exigem CSRF e Origin autorizado.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/notifications?page=1&pageSize=20` | Lista as notificações próprias, mais recentes primeiro, com metadados de paginação e contador de não lidas |
| GET | `/api/notifications/unread-count` | Retorna o contador de não lidas |
| PATCH | `/api/notifications/:notificationId/read` | Marca uma notificação própria como lida |
| POST | `/api/notifications/read-all` | Marca todas as notificações próprias ativas como lidas |

O tamanho de página padrão é 20 e o máximo é 100. A API filtra por destinatário e expiração antes de retornar resultados. Identificadores alheios ou inexistentes retornam 404 sem revelar a existência de notificações de terceiros. O destino contextual só é incluído quando a API confirma que o usuário ainda tem acesso ao recurso relacionado.
