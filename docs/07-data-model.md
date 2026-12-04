# Modelo de Dados

> Status: modelo físico implementado para contas/perfis, tokens técnicos, sessões, controles de autenticação, solicitações, anexos, propostas, versões, contratações, pagamentos, tentativas e notificações internas. Ocorrências, mensagens e demais domínios conceituais permanecem sujeitos às Features correspondentes.

## 1. Tecnologia de persistência aprovada

- **Banco de dados:** PostgreSQL.
- O PostgreSQL está aprovado como banco relacional.
- Prisma ORM será utilizado como camada de acesso tipada e Prisma Migrate para versionar e aplicar migrações.
- A versão do servidor será definida na implantação; os detalhes físicos de cada entidade são registrados no schema Prisma e nas migrations correspondentes.
- O esquema físico deverá utilizar recursos relacionais e restrições do PostgreSQL quando adequados, com migrações versionadas.

## 2. Princípios

- Persistir dados necessários à jornada e à auditoria.
- Aplicar integridade referencial e restrições no banco.
- Representar dinheiro em unidades inteiras (centavos) e moeda.
- Separar contratação, etapas de pagamento e tentativas.
- Não armazenar dados completos de cartão, códigos de segurança ou credenciais do gateway.
- Guardar apenas dados externos necessários à rastreabilidade, sanitizados.
- Definir política de retenção e exclusão conforme requisitos funcionais e obrigações aplicáveis.

## 3. Entidades conceituais

As sessões e os controles de autenticação persistem no PostgreSQL. Os identificadores apresentados ao cliente e os valores originais de e-mail/IP não são armazenados; os detalhes físicos estão descritos nas seções 3.3 a 3.6.

| Entidade | Responsabilidade |
|---|---|
| User | Identidade, credenciais protegidas, estado da conta e papel |
| Session | Sessão autenticada do usuário, identificador protegido, validade e encerramento |
| AuthAttemptState | Estado de progressão e penalidade por chave HMAC de conta ou IP |
| AuthAttemptEvent | Evento individual de autenticação associado a uma identidade protegida |
| SecurityAlert | Alerta de segurança por limiares de tentativas negadas, com escopo e prioridade |
| ClientProfile | Informações específicas do cliente |
| ProviderProfile | Informações específicas do prestador e disponibilidade |
| ServiceRequest | Solicitação publicada pelo cliente |
| Proposal | Oferta enviada por prestador para uma solicitação |
| Contract | Relação formada após aceite da proposta e execução do serviço |
| Payment | Etapa financeira INITIAL ou FINAL associada à contratação |
| PaymentAttempt | Tentativa individual de iniciar/acompanhar uma etapa no gateway |
| Occurrence | Manifestação ou disputa relacionada à contratação |
| OccurrenceMessage | Mensagem vinculada à ocorrência |
| Notification | Notificação interna e seu ciclo de leitura/expiração/exclusão |
| AuditEvent | Registro genérico de ação relevante e ator responsável |
| AccountAdminAudit | Registro de auditoria de bloqueio/desbloqueio administrativo, justificativa e responsáveis |

### 3.1. Modelo físico inicial de contas e perfis (TASK-010)

A implementação física de User inclui o estado administrativo da conta, definido na FEAT-003:

- **User:** `id` UUID, `fullName`, `email` aparado para exibição/contato, `emailNormalized` (trim + lowercase) com unicidade, `passwordHash` Argon2id, `role` (`CLIENT`, `PROVIDER`, `ADMIN`, `SUPER_ADMIN`), `status` (`ACTIVE`, `ADMIN_BLOCKED`, `DEACTIVATED`, padrão `ACTIVE`), `emailVerifiedAt` nullable, `createdAt` e `updatedAt`.
- **ClientProfile:** relação 1:1 com User e telefone opcional.
- **ProviderProfile:** relação 1:1 com User, nome profissional/comercial, descrição dos serviços, telefone, cidade/estado opcionais, categorias (`ServiceCategory[]`), modalidades (`ServiceMode[]`) e estado de visibilidade `isActive` (padrão true).
- **ProviderProfileAudit:** histórico de atualização, ativação e desativação do perfil público, com instante do evento e relação restrita ao perfil.

As operações públicas de criação aceitam somente `CLIENT` e `PROVIDER`; contas administrativas exigem provisionamento próprio e não são criadas por cadastro público. User e perfil são gravados na mesma transação. A criação deixa `emailVerifiedAt` nulo e persiste somente o hash da senha.

O campo `emailNormalized` remove espaços externos e aplica lowercase; não remove pontos nem sufixos `+` e não aplica regras específicas de provedores. O valor original aparado permanece em `email`. Essa normalização é uma convenção técnica para unicidade e busca, não uma regra de equivalência específica de provedor.

Somente `ACTIVE` permite autenticação e criação/validação de sessões. `ADMIN_BLOCKED` e `DEACTIVATED` impedem autenticação e invalidam todas as sessões. `ADMIN_BLOCKED` pode retornar a `ACTIVE` por desbloqueio autorizado, sem restaurar sessões; `DEACTIVATED` é terminal nesta entrega. As transições são serializadas com criação/validação de sessão por lock da linha User. Somente atores ativos com papel `ADMIN` ou `SUPER_ADMIN` podem bloquear/desbloquear contas `CLIENT` ou `PROVIDER`; contas administrativas não são alvos desses endpoints.

### 3.2. Tokens de verificação de e-mail (TASK-011)

`EmailVerificationToken` pertence a um User e armazena somente `tokenHash` SHA-256, `expiresAt`, `usedAt`, `invalidatedAt` e `createdAt`. O hash é único; índices por usuário/data e expiração apoiam o ciclo de vida. A exclusão do User é restrita enquanto existirem tokens/registros associados.

A tabela e o primitivo técnico de token foram implementados anteriormente, mas não integram a jornada desta entrega. Por decisão do responsável, a verificação permanece desativada e simulada: nenhum token é emitido em jornadas de usuário, nenhum link é disponibilizado, nenhuma mensagem é enviada e `emailVerifiedAt` não é alterado. Não criar mecanismo local/restrito de entrega ou depuração. A eventual ativação exige aprovação futura.

### 3.3. Auditoria de bloqueio administrativo (TASK-017)

A tabela `account_admin_audits` registra cada transição administrativa efetivada:

- `actorId` e `targetUserId`: referências a contas administrativas e contas CLIENT/PROVIDER afetadas.
- `action`: `ADMIN_BLOCK` ou `ADMIN_UNBLOCK`.
- `reason`: justificativa obrigatória, aparada, entre 1 e 1000 caracteres.
- `createdAt`: instante da operação.

A gravação da auditoria, atualização do estado e revogação de sessões ocorre na mesma transação. As relações usam `ON DELETE RESTRICT`; os índices permitem consulta por alvo, ator e data. A retenção aprovada para auditoria é de 180 dias; rotina de limpeza ainda pendente. A tabela não possui campos dedicados para senha, cookie, token, e-mail ou IP; a justificativa é texto fornecido pelo administrador e não deve incluir segredos ou dados pessoais desnecessários.

### 3.4. Sessões (TASK-016)

A tabela física `sessions` persiste uma sessão por autenticação bem-sucedida:

- `id`: UUID interno.
- `userId`: usuário proprietário.
- `tokenHash`: SHA-256 do identificador aleatório opaco enviado no cookie; o valor original nunca é persistido.
- `csrfTokenHash`: SHA-256 do token CSRF associado à sessão; o token original não é persistido.
- `createdAt`, `lastSeenAt`, `idleExpiresAt` e `absoluteExpiresAt`: ciclo de vida da sessão.
- `revokedAt` e `revocationReason`: revogação explícita e motivo aprovado no ADR-0014.

A constraint garante que a expiração ociosa não ultrapasse a absoluta e que instante/motivo de revogação sejam consistentes. O índice único do hash do cookie impede identificadores persistidos duplicados. Índices por usuário e datas de expiração/revogação apoiam validação, encerramento e limpeza. A relação com User usa exclusão restrita.

A aplicação deverá calcular a expiração ociosa como o menor valor entre atividade válida + 30 minutos e expiração absoluta. Sessões expiradas/revogadas permanecem por 30 dias após o evento correspondente e só então podem ser limpas. A persistência não implementa, por si só, a rotação do identificador ou a proteção anti-reuso, que continuam pendentes no ADR-0014.

### 3.5. Estado e eventos de tentativas de autenticação (TASK-016)

A tabela `auth_attempt_states` mantém um estado independente para cada identidade lógica de conta ou IP:

- `identifierType`: ACCOUNT ou IP.
- `identifierVersion` e `identifierDigest`: versão pública e digest HMAC-SHA-256 hexadecimal; e-mail/IP bruto nunca é persistido.
- `progressionLevel`: nível progressivo atual, iniciado em zero.
- `lastFailureAt` e `penaltyUntil`: referência à última falha e fim da penalidade ativa.
- `delayFailureCount` e `delayLastFailureAt`: cadência separada do atraso ADR-0016.
- Timestamps de criação e atualização.

A unicidade por tipo + versão + digest evita estados duplicados para a mesma chave HMAC. A contagem móvel de 15 minutos e os limiares são calculados a partir dos eventos, não de um contador agregado que perderia a precisão da janela. Atualizações concorrentes, progressão, cadência e migração HMAC deverão ser executadas em transações PostgreSQL com coordenação por identidade lógica.

A tabela `auth_attempt_events` registra cada tentativa de autenticação por identidade afetada, com resultado `INVALID_CREDENTIALS` ou `SUCCESS`; somente eventos `INVALID_CREDENTIALS` participam da contagem de falhas e dos alertas. Uma tentativa recebe um UUID de correlação comum para seus eventos de conta e IP; a combinação tentativa + estado é única. O evento guarda somente o tipo de resultado e o instante, sem e-mail/IP, senha ou token. `stateId` é uma referência UUID opaca, sem FK, para permitir que o estado inativo seja limpo após 48 horas sem falhas e sem penalidade ativa enquanto o evento permanece por 90 dias. O UUID não contém informação pessoal e continua servindo como correlação histórica sem manter a linha de estado. O UUID de correlação não identifica o usuário.

Os eventos dos últimos 15 minutos são a fonte para os limiares de progressão e de alertas. Login bem-sucedido não zera progressão nem é convertido em evento de falha. Falhas durante penalidade não avançam nem prolongam a penalidade ativa, conforme ADR-0013.

### 3.6. Alertas de segurança (TASK-016)

A tabela `security_alerts` registra ocorrências de alerta independentes das penalidades:

- Identidade protegida por tipo, versão e digest HMAC.
- Tipo do limiar: 5 falhas em 5 minutos ou 10 falhas em 15 minutos.
- Prioridade STANDARD ou HIGH, respectivamente.
- UUID do evento que disparou o alerta, contagem observada, início/fim da janela e instante do disparo.
- Timestamps de criação.

O alerta mantém um snapshot HMAC para consulta administrativa e retenção de 180 dias, sem FK para o estado de 48 horas ou evento de 90 dias. A unicidade por evento disparador + tipo torna a gravação idempotente para o mesmo cruzamento de limiar. Não há envio externo nem estado de acknowledgement definido nesta entrega; a consulta é administrativa conforme ADR-0013.

## 3.7. Solicitações de serviço (FEAT-004)

A tabela física `service_requests` implementa a primeira etapa do marketplace:

- `clientId`: usuário CLIENT proprietário; FK para `users` com exclusão restrita.
- `title` e `description`: descrição pública do serviço, limitadas a 120 e 5000 caracteres.
- `category` e `mode`: enums compartilhados `ServiceCategory` e `ServiceMode`.
- `city` e `state`: localização resumida; obrigatórias para `IN_PERSON` por constraint PostgreSQL e opcionais para `REMOTE`. Endereço completo não é armazenado nem exposto.
- `desiredExecutionAt`: expectativa de prazo do cliente, independente da validade da publicação.
- `status`: `OPEN`, `CONTRACTED`, `CANCELLED` ou `EXPIRED`; esta Feature cria OPEN e implementa CANCELLED/EXPIRED. CONTRACTED será acionado junto à aceitação de proposta.
- `publishedAt` e `expiresAt`: publicação e validade padrão de sete dias, calculada no backend.
- `cancelledAt`: instante do cancelamento pelo proprietário.

Índices apoiam listagem por cliente/data, descoberta por estado/categoria/data, expiração e filtros de localização. A expiração é processada pelo worker BullMQ em recorrência horária e reconciliada antes de listagens/ações. Anexos ficam em `service_request_attachments`, com `originalName`, `mimeType`, `sizeBytes` e conteúdo `BYTEA`; a FK usa exclusão restrita para preservar o histórico.

## 3.7.1. Anexos de solicitação

A tabela `service_request_attachments` armazena os bytes do arquivo no PostgreSQL para evitar dependência de storage externo neste MVP. O backend limita a três arquivos por solicitação e 5 MB por arquivo, permite somente JPEG, PNG, WEBP e PDF, confere assinatura binária, sanitiza o nome e exige autorização do cliente proprietário ou do prestador que consulta uma solicitação OPEN/contratada para download.

## 3.8. Propostas (FEAT-004)

A tabela física `proposals` registra cada oferta do prestador:

- `serviceRequestId` e `providerId`: solicitação e prestador autores, ambos com FK e exclusão restrita.
- `amountCents`: valor total em centavos inteiros; constraint impede valor não positivo.
- `description`, `estimatedCompletionAt` e `notes`: descrição obrigatória, prazo estimado e observações opcionais.
- `status`: `PENDING`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`, `CANCELLED` ou `EXPIRED`.
- `version`: versão vigente, iniciando em 1.

Um índice único parcial PostgreSQL garante uma única proposta `PENDING` ou `ACCEPTED` por solicitação/prestador. A retirada/recusa/cancelamento/expiração libera o par para novo envio quando as regras do fluxo permitirem.

## 3.9. Histórico de versões de proposta

`proposal_versions` preserva snapshots imutáveis das versões anteriores: número, valor, descrição, prazo estimado, observações e instante da alteração. A gravação do snapshot e a atualização da proposta ocorrem na mesma transação. A chave única `(proposal_id, version_number)` evita versões duplicadas.

## 3.10. Contratação inicial (FEAT-004)

`contracts` é criada no aceite da proposta e possui relação 1:N histórica com `service_requests` e 1:1 com `proposals`. Um índice único parcial permite somente um contrato não cancelado por solicitação, preservando a possibilidade de uma nova contratação após cancelamento por ausência de pagamento. Registra `clientId`, `providerId`, `totalAmountCents`, `acceptedAt`, `initialPaymentDueAt` e status. O estado inicial é `AWAITING_INITIAL_PAYMENT`; o prazo é calculado como 24 horas após o aceite. A Feature não inicia nem confirma transações financeiras. As etapas INITIAL/FINAL e tentativas do gateway serão implementadas separadamente.

## 4. Relações conceituais

```mermaid
erDiagram
  USER ||--o{ SESSION : owns
  USER ||--o{ SESSION_AUDIT_EVENT : generates
  USER ||--o{ ACCOUNT_ADMIN_AUDIT : actor_or_target
  AUTH_ATTEMPT_STATE o|--o{ AUTH_ATTEMPT_EVENT : records
  USER ||--o| CLIENT_PROFILE : has
  USER ||--o| PROVIDER_PROFILE : has
  USER ||--o{ SERVICE_REQUEST : creates
  SERVICE_REQUEST ||--o{ PROPOSAL : receives
  USER ||--o{ PROPOSAL : submits
  PROPOSAL ||--o| CONTRACT : accepted_as
  CONTRACT ||--o{ PAYMENT : has
  PAYMENT ||--o{ PAYMENT_ATTEMPT : records
  CONTRACT ||--o{ OCCURRENCE : may_have
  OCCURRENCE ||--o{ OCCURRENCE_MESSAGE : contains
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ AUDIT_EVENT : performs
```

O diagrama é conceitual e não substitui as regras de cardinalidade e integridade que serão definidas nas migrações.

## 5. Controle de tentativas de autenticação

A modelagem física aprovada e materializada na TASK-016 utiliza:

- `AuthAttemptState`: uma linha por tipo + versão + digest HMAC, com nível progressivo, última falha, penalidade e cadência de atraso.
- `AuthAttemptEvent`: evento individual de autenticação, com UUID de tentativa correlacionando as identidades de conta e IP; somente eventos inválidos contam para progressão.
- `SecurityAlert`: snapshot de alerta por identidade HMAC, limiar e evento disparador.

A janela móvel de 15 minutos é calculada consultando os eventos vinculados ao estado. Os índices compostos por estado/instante suportam essas consultas; o índice de instante global apoia retenção. A limpeza remove estados somente após não haver penalidade ativa e 48 horas desde a última falha. A referência UUID dos eventos não possui FK, preservando os eventos por 90 dias mesmo após a limpeza do estado. Alertas preservam seu digest HMAC por 180 dias e não dependem da existência do estado/evento original.

A migração HMAC deve operar em transação, sob coordenação PostgreSQL por identidade lógica, preservando o estado mais restritivo e reatribuindo eventos sem duplicar falhas. Alertas também são registros dependentes da versão HMAC e precisam ser migrados/reconciliados antes de remover a chave anterior. A chave anterior permanece até não haver registros dependentes, respeitando o mínimo de 24 horas após a rotação (ADR-0018).

Os modelos e índices foram adicionados ao Prisma e às migrations `20261129220000_authentication_session_abuse_persistence` e `20261129240000_security_alert_query_index`. Os serviços de autenticação, transações, coordenação de locks e migração HMAC sob demanda estão integrados; validação Prisma/PostgreSQL e testes reais permanecem pendentes. A rotina de retenção/limpeza e a operação de rotação HMAC ainda não foram implementadas.


## 5.1. Sessões e auditoria administrativa

- `Session`: sessão persistida, hash do cookie e hash CSRF, prazos ocioso/absoluto e motivo de revogação.
- `SessionAuditEvent`: evento de criação, renovação, logout, expiração, revogação ou encerramento de outras sessões. Registra usuário, ação, instante, motivo e quantidade afetada; não armazena cookie, token nem identificador bruto da sessão.
- `AccountAdminAudit`: ator, usuário-alvo, ação de bloqueio/desbloqueio, justificativa e instante. A escrita ocorre na mesma transação da alteração de estado e revogação.
- A retenção aprovada para auditoria de sessões e administração é de 180 dias. O `AuthRetentionService` implementa exclusão transacional em lotes limitados para sessões, estados/eventos/alertas, tokens e auditorias; o worker BullMQ executa a limpeza em recorrência horária, com retry e logs agregados.
## 6. Pagamentos

Uma contratação possui duas etapas independentes:
- `INITIAL`: metade inicial do valor.
- `FINAL`: saldo restante.

Cada etapa possui seu próprio registro e uma ou mais tentativas rastreáveis conforme as regras de retry. Uma tentativa não deve sobrescrever a evidência de uma tentativa anterior.

Campos conceituais de Payment:
- Identificador interno.
- Identificador da contratação.
- Etapa (`INITIAL` ou `FINAL`).
- Valor em centavos.
- Moeda.
- Estado interno.
- Datas de criação e atualização.

Campos conceituais de PaymentAttempt:
- Identificador interno.
- Identificador do pagamento.
- Referência enviada ao gateway.
- Identificador externo retornado, quando existir.
- Estado e resposta normalizada.
- Ambiente e indicador de simulação.
- Código HTTP e metadados técnicos sanitizados.
- Datas de início e conclusão.

Não armazenar token Bearer, dados completos de cartão, código de segurança ou segredos em payloads persistidos.

## 7. Integridade e consistência

- Uma contratação não pode ter mais de um pagamento ativo por etapa, conforme política de tentativas definida.
- A soma das etapas deve corresponder exatamente ao valor contratado.
- A contratação só avança conforme as confirmações previstas nas regras funcionais.
- Operações de atualização de estado devem ser atômicas.
- Eventos ou callbacks repetidos não podem duplicar efeitos.
- Exclusões devem respeitar dependências, auditoria e políticas de retenção.
- A API Staging não é fonte de persistência: o histórico pertence ao banco local.

## 8. Índices e restrições a avaliar

Na implementação, avaliar:
- Índices para chaves estrangeiras e consultas frequentes.
- Unicidade de referências internas e chaves de idempotência.
- Restrições para valores positivos e enums válidos.
- Índices compostos para listagens por proprietário, estado e data.
- Índices únicos por tipo de chave e identificador HMAC para estado de autenticação.
- Índices por instante final de penalidade/última falha para avaliação e limpeza de estados expirados.
- Transações para aceite de proposta, criação de contratação e alterações financeiras.

## 9. Evolução

Atualizar este documento quando houver alteração de entidade, relacionamento, restrição, estado ou política de retenção. Toda alteração estrutural deve possuir migração e testes correspondentes.

## 10. Persistência física de contratações e pagamentos — FEAT-005

A migration 20261130200000_contract_payments_gateway acrescenta ao modelo Contract os campos completedAt, finalPaymentDueAt e finalPaymentReminderAt e materializa:

### Payment

- Uma linha por contratação e etapa, com unicidade em (contract_id, stage).
- Etapa INITIAL ou FINAL.
- amount_cents inteiro, calculado no backend.
- Estado PENDING, PROCESSING, PAID, FAILED, CANCELLED ou EXPIRED.
- due_at e paid_at; constraint garante paid_at somente quando status=PAID.

### PaymentAttempt

- Uma linha por tentativa, sem sobrescrever tentativas anteriores.
- attempt_number sequencial por Payment e method PIX/CARD.
- gateway_reference única e gateway_payment_id opcional.
- gateway_status normalizado, environment e simulated.
- Constraint atual limita o ambiente a staging e simulated=true, evitando que registros demonstrativos sejam confundidos com liquidações reais.
- Índice único parcial payment_attempts_one_active_per_payment_idx garante no máximo uma tentativa PENDING/PROCESSING por Payment.

A criação do Payment INITIAL ocorre na mesma transação do aceite da proposta. A criação do Payment FINAL ocorre na transação que registra a conclusão do serviço pelo prestador. Os valores são armazenados em centavos; INITIAL = floor(total / 2) e FINAL = total - INITIAL, garantindo soma exata.

A API Staging não persiste transações. Por isso, Payment e PaymentAttempt são a fonte de histórico da aplicação. O identificador retornado pelo gateway é armazenado para chamadas de ação simulada, sem guardar token, código PIX demonstrativo, dados de cartão ou payloads desnecessários.

**Limitação de borda:** os requisitos não definem valor mínimo para a proposta. Um valor total de um centavo produz etapa INITIAL igual a zero centavos; a API recusa iniciar uma etapa sem valor pagável. Definir um mínimo comercial exige decisão de produto e não foi introduzido implicitamente.


### 3.7. Notificações internas (FEAT-007)

A tabela física `notifications` contém:

- `id`: UUID.
- `userId`: destinatário, com FK para User e exclusão restrita.
- `type`: evento de domínio (proposta recebida/aceita/recusada, pagamento confirmado/falhou, serviço concluído e pagamento final vencido).
- `title` e `message`: conteúdo apresentado na central, com limites de tamanho no banco.
- `resourceType` e `resourceId`: referência contextual tipada; a relação polimórfica é validada pelo serviço antes de gerar o link de navegação.
- `eventKey`: chave única determinística por evento e destinatário, para impedir notificações duplicadas em reexecuções.
- `createdAt`, `readAt` e `expiresAt`: criação, leitura e retenção.

Índices apoiam listagem ordenada por destinatário, filtro de leitura e limpeza por expiração. A retenção é de 90 dias a partir da criação, independentemente da leitura. A rotina de exclusão remove somente notificações vencidas.
