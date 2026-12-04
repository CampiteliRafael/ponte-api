# TASK-013 — Derivação HMAC versionada para identificadores de autenticação

- **Feature:** FEAT-003 — Autenticação, sessão e proteção contra abuso
- **Estado:** IN_PROGRESS
- **Data:** 2026-11-29
- **Requisitos relacionados:** ADR-0013, ADR-0016 e ADR-0018
- **Dependências:** TASK-012 concluída; decisão de rotação aprovada no ADR-0018
- **Branch:** `feat/FEAT-003-authentication-session-abuse-protection`
- **SHA-base:** `632fdb466276d1a6ace0c93e38036b3ec1878842`

## Objetivo

Implementar a derivação criptográfica e a configuração versionada dos identificadores de conta/IP que serão usados pela persistência de tentativas de autenticação, sem implementar login, penalidades, alertas ou endpoints.

## Implementação

- Criado `AuthIdentifierService`, registrado e exportado pelo `AppModule`.
- Derivação em duas etapas: HKDF-SHA-256 deriva uma chave específica por versão e finalidade a partir do segredo raiz; HMAC-SHA-256 produz o digest hexadecimal do valor canônico.
- Separação explícita de domínio entre `ACCOUNT` e `IP`, incluindo versão no contexto HKDF.
- `deriveForWrite` retorna exclusivamente a versão ativa; `deriveForLookup` retorna a ativa e, quando configurada, a anterior.
- E-mail de conta normalizado pela função existente. A função foi extraída para `users/email-address.ts` e continua reexportada pelo módulo anterior para preservar os imports existentes.
- IP é validado com `node:net` e normalizado antes da derivação: IPv4 decimal canônico; IPv6 comprimido/em minúsculas; IPv4 mapeado em IPv6 convertido para a identidade IPv4. Entradas inválidas, zone IDs e formatos ambíguos são rejeitados. A resolução de proxy confiável permanece na camada HTTP e não faz parte deste serviço.
- Keyring carregado sob demanda e mantido em memória durante a vida da instância. Configuração ausente/inválida gera erro genérico, sem fallback; o erro não inclui segredo nem identificador bruto.
- Segredos Base64 canônicos de pelo menos 32 bytes; versões distintas e segredos ativo/anterior distintos; variáveis anteriores devem ser fornecidas em par.
- Nenhum segredo real foi adicionado ao repositório. `.env.example` contém somente nomes e placeholders comentados.

## Configuração do backend

| Variável | Obrigatória | Finalidade |
|---|---|---|
| `AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION` | Sim, quando o serviço for utilizado | Identificador público da versão ativa |
| `AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64` | Sim, quando o serviço for utilizado | Segredo ativo em Base64, mínimo 256 bits |
| `AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION` | Opcional, em par | Versão anterior durante rotação |
| `AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64` | Opcional, em par | Segredo anterior em Base64 |

Gerar cada segredo independentemente com `openssl rand -base64 32`. Configurar somente no backend/secret store; não compartilhar valores em chats, commits, logs ou evidências. O keyring é carregado na primeira derivação e mantido até o processo reiniciar; a ativação/rotação exige configuração coordenada e reinício de todas as instâncias. Seguir o período de retenção e as condições de remoção do ADR-0018.

## Fora do escopo

- Persistência/migração de estado e eventos de falha no PostgreSQL (Task subsequente).
- Login, logout, sessões, penalidades, atraso progressivo, alertas e recuperação de senha.
- Resolução de proxy confiável e seleção segura do IP remoto/encaminhado.
- Política geral de retenção/limpeza dos estados.
- Rotação operacional automatizada ou gerenciamento de segredos por provedor externo.
- Teste de carga e calibração de produção: BLOQUEADO pela ausência de runtime representativo.

## Critérios de conclusão

- [x] Serviço isolado implementado e registrado no módulo da API.
- [x] Segredos lidos somente da configuração do backend e nunca versionados.
- [x] Identificador persistível contém versão + digest; nunca contém o valor original.
- [x] Chaves derivadas para conta e IP são criptograficamente separadas.
- [x] A versão ativa é a única elegível para novas gravações.
- [x] A versão anterior pode ser derivada para leituras/migração durante compatibilidade.
- [x] Configuração sem chave necessária falha de forma fechada.
- [x] E-mail de conta utiliza a normalização compartilhada existente.
- [x] IP utiliza normalização canônica IPv4/IPv6 aprovada antes da derivação.
- [x] Testes unitários de derivação/configuração e integração PostgreSQL de migração/rollback executados e aprovados na CI #392.
- [x] Formatação, lint, typecheck, 182 testes em 29 arquivos, build e 3 jornadas E2E aprovados na CI #392 (`46338549342`).
- [x] Documentação e registros da FEAT-003 atualizados.
- [x] Migração/reconciliação HMAC concorrente entre pools e rollback transacional validados com PostgreSQL real na CI #392.

## Testes da Task

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Digest determinístico para mesma entrada, finalidade e versão | Unitário | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| E-mail de conta normalizado antes da derivação | Unitário | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| Representações equivalentes de IPv6 geram o mesmo identificador | Unitário | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| IPv4 mapeado em IPv6 converge para o identificador IPv4 | Unitário | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| IP inválido, zone ID e IPv4 ambíguo são rejeitados | Unitário | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| Separação criptográfica entre ACCOUNT e IP | Unitário | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| Digests distintos entre versões | Unitário | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| Derivação ativa/anterior para lookup; ativa para write | Unitário | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| Ausência de chave ativa e par anterior incompleto | Unitário | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| Versões duplicadas, segredo repetido, Base64 inválido ou menor que 256 bits | Unitário | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| Entrada vazia e finalidade inválida | Unitário | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| Erro de configuração não revela segredo ou identificador bruto | Regressão | APROVADO na CI #392 (`46338549342`) | `auth-identifier.service.spec.ts` |
| Reconciliação HMAC ativo/anterior entre dois pools independentes | Integração PostgreSQL | APROVADO na CI #392 (`46338549342`) | `authentication-persistence.integration.spec.ts` |
| Rollback atômico após falha de inserção de evento durante migração | Integração PostgreSQL | APROVADO na CI #392 (`46338549342`) | `authentication-persistence.integration.spec.ts` |
| Formatação, lint, typecheck, testes e build | Qualidade/CI | APROVADO | CI #392 (`46338549342`); 182 testes/29 arquivos |

## Arquivos criados ou modificados

- `apps/api/src/auth/auth-identifier.service.ts`
- `apps/api/src/auth/auth-identifier.service.spec.ts`
- `apps/api/src/users/email-address.ts`
- `apps/api/src/users/user-profile.service.ts` (extração/reexportação da normalização sem alterar o comportamento)
- `apps/api/src/app.module.ts`
- `.env.example`
- `docs/09-environment-and-operations.md`
- `README.md`
- `docs/implementation/README.md`
- `docs/implementation/FEAT-003-authentication-and-progressive-throttling.md`

## Limitações e riscos

- Esta Task fornece os identificadores e candidatos de consulta. A leitura, migração e reconciliação dos estados persistidos são implementadas pela TASK-016, que consome o serviço sob advisory locks.
- A chave anterior não poderá ser removida antes de 24 horas após a rotação nem enquanto houver registros que ainda a referenciem.
- Normalização canônica de IP, derivação e configuração HMAC cobertas por testes unitários aprovados. A resolução de proxy e a persistência/migração são tratadas nas TASK-015/016.
- O serviço não deve ser tratado como controle funcional completo enquanto a persistência de estados e o fluxo de autenticação não estiverem implementados.
- Os limites de admissão Argon2id da TASK-012 continuam sujeitos a teste de carga antes de produção.

## Evidências e continuidade

Validação remota registrada na CI #392 (`46338549342`): migrations PostgreSQL, Prisma generate, formatação, lint, typecheck, 182 testes em 29 arquivos, build e 3 jornadas E2E passaram. Os testes unitários de derivação/configuração, reconciliação concorrente entre dois pools e rollback transacional passaram. A Task permanece IN_PROGRESS. BLOQUEADO: rotação operacional coordenada, prova de ausência de registros dependentes da chave anterior e remoção da chave exigem ambiente multi-instância/secret store de staging; o runbook foi documentado, mas não foi executado.


## Integração com persistência — 2026-11-29

A TASK-016 agora utiliza os candidatos ativo/anterior do `AuthIdentifierService` sob advisory locks transacionais para localizar e migrar estados de autenticação sob demanda. Quando há apenas estado anterior, sua identidade é atualizada para a versão ativa; quando ambas existem, eventos são reconciliados sem duplicar a mesma tentativa/estado, snapshots de alertas são migrados e o estado mais restritivo é preservado. A remoção de chave anterior continua proibida enquanto houver qualquer registro dependente.

A migração sob demanda foi executada em PostgreSQL real e validada sob concorrência entre dois pools independentes no teste `reconciles previous and active HMAC states without losing events or alerts`. O teste `rolls back every HMAC migration write when a later event insert fails` provoca uma violação de unicidade após o início da reconciliação e confirma que estados, eventos e alertas permanecem integralmente no estado anterior, comprovando rollback atômico. Ambos passaram na CI #392. A TASK-013 continua IN_PROGRESS somente pela rotação operacional coordenada, comprovação de ausência de registros dependentes da chave anterior e validação pré-produção.

## Integração ao fluxo de autenticação — 2026-11-29

O serviço HMAC agora é consumido pelo `AuthService`: e-mail normalizado e IP resolvido pelo middleware geram candidatos ativo/anterior para falhas e sucessos de autenticação. `AuthAttemptStateService` adquire locks para ambas as versões, migra/reconcilia estado/eventos/alertas sob demanda e grava novos eventos somente na versão ativa.

O uso no login e a persistência passaram nos testes PostgreSQL/HTTP. A reconciliação HMAC ativo/anterior foi exercitada concorrentemente entre dois pools independentes e o rollback transacional foi comprovado após falha de inserção de evento. A rotação operacional coordenada e a prova de ausência de registros dependentes permanecem pendentes.
