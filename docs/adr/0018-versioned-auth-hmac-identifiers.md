# ADR-0018 — Versionamento e rotação de chaves HMAC para identificadores de autenticação

- **Estado:** Accepted
- **Data:** 2026-11-29
- **Relacionadas:** ADR-0013, ADR-0016, ADR-0017

## Contexto

A proteção progressiva de autenticação utiliza HMAC-SHA-256 para derivar identificadores de conta e endereço IP, sem persistir os valores originais. Como o segredo pode precisar ser substituído, os registros persistidos precisam continuar localizáveis durante a transição. Trocar a chave de forma imediata faria os mesmos identificadores produzirem digests diferentes e poderia reiniciar silenciosamente contadores, níveis de progressão ou penalidades ainda vigentes.

## Decisão

Adotar identificadores versionados e uma rotação com **uma chave ativa e, no máximo, uma chave anterior**:

1. Cada chave possui um identificador público de versão, distinto do segredo. A versão acompanha cada digest persistido.
2. O segredo raiz de cada versão permanece fora do banco e do repositório. A partir dele são derivadas chaves distintas por finalidade (conta e IP), com separação explícita de domínio. A implementação usa HKDF-SHA-256 com contexto de versão/finalidade para derivar a chave e HMAC-SHA-256 para produzir o digest do valor canônico.
3. A chave ativa é usada para novas gravações. Durante a janela de compatibilidade, a chave anterior é usada somente para localizar registros ainda não migrados.
4. Para cada consulta, a aplicação deriva o identificador com a chave ativa e, se configurada, com a chave anterior. A leitura e a migração do estado anterior para o identificador ativo devem ocorrer atomicamente no PostgreSQL, sob coordenação/lock que serialize operações concorrentes para o mesmo identificador lógico.
5. A migração deve preservar integralmente eventos, contadores, nível de progressão, última falha, penalidade ativa e qualquer estado de cadência associado. Após a migração, novas gravações ocorrem somente sob a versão ativa.
6. Se forem encontrados registros nas duas versões, a reconciliação deverá preservar todos os eventos e o estado mais restritivo sem duplicar falhas. Se não for possível reconciliar de forma inequívoca, a operação falha de forma fechada; nunca descarta ou reinicia estado para permitir autenticação.
7. Todas as instâncias da API devem operar com o mesmo par de versões/chaves durante uma rotação. Uma instância sem uma chave necessária não pode ignorar o estado correspondente nem gravar silenciosamente sob uma versão divergente.
8. A chave anterior deverá permanecer disponível por **pelo menos 24 horas após a ativação da nova chave** e por mais tempo enquanto houver registros persistidos que ainda dependam dela. A remoção só é permitida após o prazo mínimo e a confirmação de que não há registros remanescentes associados à versão anterior.
9. Não iniciar uma segunda rotação enquanto a versão anterior ainda estiver em uso. A rotação é operacionalmente coordenada; não se admite convivência de instâncias que gravem sob versões ativas divergentes.
10. Ausência de chave necessária, configuração inconsistente, falha de consulta/migração ou indisponibilidade do PostgreSQL resultam em fail-closed, conforme ADR-0013.

## Consequências

- A rotação não reinicia nem enfraquece a progressão de autenticação.
- O banco armazena apenas versão e digest HMAC, nunca o e-mail/IP original nem o segredo.
- A migração exige transação e coordenação concorrente no PostgreSQL.
- O período de 24 horas é um mínimo, não uma autorização para remover a chave enquanto houver registros antigos.
- A operação de rotação precisa ser documentada e executada de forma coordenada entre todas as instâncias.
- A implementação deverá testar concorrência, migração idempotente, coexistência de registros nas duas versões, ausência de chaves e falhas de banco.

## Fora do escopo desta decisão

Esta ADR não define a normalização canônica de IPv4/IPv6, a política geral de retenção/limpeza dos estados de autenticação, nem os limites específicos de verificação de e-mail e recuperação de senha. Esses itens continuam sujeitos a especificação própria. A ADR também não aprova o início do fluxo de login ou a implementação do atraso progressivo do ADR-0016.

## Revisão

Revisar esta decisão se a operação exigir mais de uma versão anterior simultânea, se o volume de estados tornar a migração síncrona inadequada ou se evidências de segurança/produção justificarem outro mecanismo. Qualquer mudança deverá preservar a semântica de progressão aprovada no ADR-0013.


## Complemento técnico aprovado — 2026-11-29 (identificadores canônicos e retenção)

Os valores de IP usados como entrada para os identificadores HMAC seguem a normalização aprovada no ADR-0013: IPv4 decimal canônico; IPv6 comprimido e em minúsculas; IPv4 mapeado em IPv6 convertido para identidade IPv4; endereços inválidos, zone IDs e formatos ambíguos rejeitados. Não haverá agrupamento por prefixo.

A limpeza dos registros antigos deverá respeitar os períodos de retenção aprovados no ADR-0013 e nunca remover estado ainda necessário à migração. A chave anterior não poderá ser removida enquanto existirem registros que dependam dela, ainda que o prazo mínimo de 24 horas já tenha transcorrido.

O serviço de derivação HMAC com chave ativa/anterior, separação por finalidade e normalização canônica está implementado na branch da FEAT-003. A migração concorrente/idempotente de registros persistidos, reconciliação entre versões, preservação dos estados e retenção operacional da chave anterior ainda não foram implementadas nem testadas.


A TASK-016 adicionou persistência de digests versionados também para snapshots de `SecurityAlert`. A migração futura deverá mover/reconciliar estados, reatribuir eventos e atualizar snapshots de alertas antes de considerar a chave anterior sem dependências. A migration estrutural não executa essa rotação; a implementação transacional permanece pendente.


## Complemento de implementação — 2026-11-29

A branch da FEAT-003 agora contém `AuthAttemptTransactionService`: os locks são derivados por SHA-256 de um domínio fixo mais tipo, versão e digest HMAC; o identificador original nunca participa do lock. As chaves são deduplicadas e ordenadas numericamente antes da aquisição via `pg_advisory_xact_lock` dentro de uma transação Prisma. A operação de domínio só é chamada depois da aquisição de todos os locks; erro de banco interrompe a transação.

O chamador deverá incluir simultaneamente os candidatos HMAC ativo/anterior para conta e IP. A reconciliação, migração de eventos/alertas e atualização dos estados ainda não estão integradas. Testes unitários foram adicionados, mas aguardam execução; a concorrência e o rollback precisam ser comprovados com PostgreSQL real antes de concluir a Task.


## Estado de implementação e validação — 2026-11-30

Este complemento atualiza as observações históricas acima que descreviam a migração/rollback como ainda não implementados.

- `AuthIdentifierService` fornece candidatos ativo/anterior; `AuthAttemptTransactionService` adquire advisory locks PostgreSQL determinísticos para as versões concorrentes.
- `AuthAttemptStateService` migra e reconcilia estado, eventos e snapshots de alertas dentro da transação que registra a tentativa. Novas gravações usam somente a versão ativa.
- O teste PostgreSQL `reconciles previous and active HMAC states without losing events or alerts` valida a reconciliação concorrente entre dois pools independentes.
- O teste `rolls back every HMAC migration write when a later event insert fails` força uma violação de unicidade após a reconciliação começar e confirma que os registros de estado, eventos e alertas são restaurados integralmente pelo rollback da transação.
- Ambos os cenários passaram na CI #392 (`46338549342`), junto com 182 testes em 29 arquivos, migrations PostgreSQL, Prisma generate, format, lint, typecheck, build e 3 jornadas E2E Chromium.

**Pendências operacionais:** a rotação ainda exige procedimento coordenado entre todas as instâncias, comprovação de que não há estados/alertas dependentes da chave anterior e validação em ambiente representativo. A chave anterior permanece obrigatória por pelo menos 24 horas e até que não existam registros dependentes; o sucesso dos testes de migração/rollback não autoriza removê-la automaticamente. Não iniciar outra rotação enquanto a anterior ainda estiver em uso.


## Compatibilidade de namespace durante renomeações — 2026-12-01

Os identificadores usados para derivar os digests HMAC e as chaves de advisory lock são **constantes de protocolo**, não nomes de apresentação do produto. A implementação mantém deliberadamente os domínios históricos `juntosefaz/auth-identifiers/...` e `juntosefaz/auth-attempt-state-lock/v1`, mesmo após a marca, os pacotes e o repositório adotarem o nome Ponte.

- Alterar o salt/contexto HKDF sem uma migração versionada faz os mesmos identificadores e a mesma chave produzirem digests diferentes, embora o campo de versão persistido permaneça igual. Estados de autenticação e snapshots de alertas existentes deixariam de ser localizados pelos candidatos atuais.
- Alterar o namespace dos advisory locks faz versões antigas e novas da aplicação calcularem locks diferentes para o mesmo identificador lógico, quebrando a serialização entre instâncias durante uma atualização gradual.
- Renomeações de produto, domínio, pacote ou repositório não autorizam alterar esses valores. Uma mudança futura exige protocolo/versionamento explícito, estratégia de leitura compatível, migração dos registros persistidos e testes de concorrência entre versões.
- Testes unitários fixam um digest conhecido e uma chave de lock conhecida para impedir alterações acidentais nesses identificadores.
