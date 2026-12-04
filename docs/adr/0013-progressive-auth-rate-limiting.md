# ADR-0013 — Limitação progressiva de tentativas de autenticação

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

A autenticação por e-mail e senha precisa reduzir tentativas automatizadas e repetidas de acesso indevido. A proteção deve dificultar abuso sem introduzir bloqueio permanente automático de contas legítimas como consequência exclusiva de falhas de autenticação.

Esta decisão complementa o ADR-0008 e define a política geral. Os parâmetros aprovados em 2026-11-29 estão registrados no complemento ao final desta ADR.

## Alternativas consideradas

- **Sem limitação de tentativas:** não oferece proteção suficiente contra tentativas automatizadas.
- **Bloqueio permanente automático após um limite fixo:** pode causar indisponibilidade prolongada para usuários legítimos e permitir abuso para impedir o acesso de terceiros.
- **Limitação com bloqueio temporário progressivo:** aumenta temporariamente a restrição quando os limites definidos são atingidos, sem tornar o bloqueio permanente automático.

## Decisão

Adotar limitação de tentativas de autenticação com **bloqueio temporário progressivo** quando os limites definidos forem atingidos.

- O controle será aplicado no backend; a interface não será autoridade para impor ou dispensar a restrição.
- A progressão deverá resultar em bloqueios temporários, conforme parâmetros a serem definidos na especificação técnica.
- Não haverá bloqueio permanente automático da conta exclusivamente em razão de tentativas de autenticação.
- Os parâmetros de contagem, progressão e duração aprovados estão consolidados no complemento de 2026-11-29; calibração operacional, limites complementares de admissão e detalhes de persistência permanecem necessários antes da implementação.
- A implementação deverá considerar abuso direcionado contra contas de terceiros e evitar que a própria proteção facilite negação de serviço.
- Respostas e mensagens de autenticação não deverão revelar informações desnecessárias sobre a existência ou estado de contas.

## Parâmetros originalmente pendentes (histórico)

- Número de tentativas permitido e janela de contagem.
- Critérios e níveis de progressão dos bloqueios.
- Duração de cada bloqueio e condições de retorno ao estado normal.
- Escopo de contagem (por conta, endereço de origem ou combinação) e tratamento de origens compartilhadas.
- Estratégias complementares de mitigação de abuso, monitoramento e auditoria.
- Comportamento e mensagens apresentados ao usuário durante uma restrição temporária.

Esses itens foram parcialmente resolvidos pelo complemento aprovado em 2026-11-29. Os detalhes explicitamente listados como pendentes no complemento ainda exigem definição técnica antes da implementação.

## Consequências

### Benefícios
- Reduz a viabilidade de tentativas repetidas e automatizadas.
- Evita bloqueio permanente automático de contas por falhas de autenticação.
- Mantém a política de proteção centralizada no backend.

### Custos e cuidados
- A calibração dos limites exige testes e monitoramento.
- Controles baseados somente em endereço IP podem afetar usuários em redes compartilhadas; controles baseados somente em conta podem ser explorados para causar indisponibilidade a terceiros.
- Mensagens e respostas devem evitar exposição de dados que facilitem enumeração de contas ou contorno das proteções.

## Revisão

Revisar os parâmetros se métricas de abuso, falsos positivos, impacto em usuários legítimos ou mudanças nas recomendações de segurança demonstrarem necessidade.

Esta ADR registra uma decisão de política. A limitação e os bloqueios ainda não foram implementados ou testados.

## Complemento aprovado — 2026-11-28

- O controle permanece no backend e utiliza bloqueio temporário progressivo; não haverá bloqueio permanente automático por falhas de autenticação.
- O rate limiting geral da API será de 100 requisições por minuto por IP, com resposta HTTP 429 ao exceder. Rotas de autenticação, verificação e recuperação de senha permanecem sujeitas aos controles específicos.
- Alertas: 5 tentativas negadas em 5 minutos geram alerta; 10 tentativas negadas em 15 minutos geram alerta de prioridade elevada.
- A contagem de alertas será independente por usuário e por IP.
- Alertas serão registrados no PostgreSQL e consultados na área administrativa; não haverá notificações externas no MVP.

**Nota de rastreabilidade:** os valores numéricos da progressão foram aprovados e estão consolidados na tabela do complemento de 2026-11-29 abaixo. Eles são independentes dos limiares de alerta, que constituem uma política distinta.

Os parâmetros gerais acima complementam esta ADR. A calibração numérica foi registrada no complemento aprovado em 2026-11-29. Os limiares de alerta continuam sendo uma política distinta da progressão.


## Complemento aprovado — 2026-11-29

### Escopo e contagem

A limitação progressiva será aplicada no backend com dois controles independentes, avaliados em conjunto:

- **Conta:** chave derivada do endereço de e-mail normalizado, inclusive quando o endereço não corresponder a uma conta cadastrada. A representação persistida não deverá permitir recuperar o e-mail original.
- **Origem:** endereço IP do cliente obtido de forma confiável. A representação persistida deverá ser protegida; não confiar em cabeçalhos encaminhados enviados diretamente pelo cliente.

Cada chave mantém sua própria progressão. Uma falha de autenticação incrementa os controles aplicáveis à conta e ao IP. Uma penalidade ativa em qualquer um deles é considerada para a tentativa, sem somar durações: a referência é o maior prazo de penalidade ainda vigente.

A contagem de cada nível considera falhas de autenticação dentro de uma janela móvel de 15 minutos. Ao atingir o limiar, aplica-se a duração correspondente, zera-se o contador daquele ciclo e avança-se um nível. A progressão permanece no nível alcançado após o término da penalidade. Se não houver nova falha para a chave durante 24 horas, a progressão dessa chave retorna ao primeiro nível. Autenticação bem-sucedida, por si só, não reinicia a progressão.

| Nível | Falhas no ciclo de 15 minutos | Penalidade |
|---|---:|---:|
| 1 | 5 | 1 minuto |
| 2 | 7 | 5 minutos |
| 3 | 10 | 15 minutos |
| 4 | 12 | 30 minutos |
| 5 | 15 | 60 minutos |
| 6 e seguintes | 15 por ciclo | 120 minutos |

Durante uma penalidade, novas falhas não prolongam o prazo em andamento nem avançam a progressão. A contagem do próximo ciclo começa após o fim da penalidade. A ausência de falhas por 24 horas é medida desde a última falha registrada para a chave.

### Autenticação durante penalidade automática — alternativa B aprovada

Uma penalidade automática por falhas de autenticação **não rejeita antecipadamente uma tentativa apenas porque a chave de conta ou IP está penalizada**. O backend continua verificando as credenciais e permite concluir a autenticação quando elas forem válidas, desde que não exista outra restrição independente, como bloqueio administrativo, conta desativada, sessão/credencial inválida ou controle de admissão geral da API.

A penalidade automática atua sobre novas tentativas com credenciais inválidas: falhas adicionais durante o período não ampliam nem prolongam o bloqueio ativo. A verificação de credenciais durante penalidade aumenta a exposição a consumo computacional; portanto, a implementação deverá aplicar controles independentes de admissão e concorrência antes do cálculo Argon2id, sem transformar o bloqueio progressivo em bloqueio absoluto de usuários legítimos.

Esta exceção não se aplica a bloqueios administrativos. Bloqueio administrativo por suspeita de comprometimento mantém os efeitos definidos no ADR-0014, inclusive invalidação de sessões.

### Proteções e requisitos de implementação

- Não bloquear permanentemente uma conta ou endereço IP por falhas de autenticação.
- Não revelar se a conta existe, qual chave acionou a penalidade, o nível de progressão ou os limites internos. Manter respostas públicas genéricas e coerentes para credenciais inválidas.
- Usar transações/atualizações atômicas no PostgreSQL para evitar que requisições concorrentes ultrapassem limiares ou apliquem progressões inconsistentes.
- Proteger identificadores de conta e origem com HMAC ou mecanismo equivalente com segredo fora do banco; não usar hash simples de e-mail como proteção contra enumeração offline.
- Normalizar e-mail de forma consistente antes de derivar a chave. A normalização IPv4/IPv6 aprovada está descrita no complemento técnico de 2026-11-29; não há agrupamento por prefixo.
- Confiar em cabeçalhos Forwarded/X-Forwarded-For somente quando a requisição vier de proxy explicitamente confiável e configurado. Caso contrário, usar o endereço remoto observado pelo servidor.
- Não registrar senhas, tokens, cookies ou valores brutos desnecessários de identificadores nos logs e eventos de auditoria.
- A retenção/limpeza e a rotação/versionamento HMAC foram definidos nos complementos aprovados de 2026-11-29; a implementação e os testes permanecem pendentes.
- Aplicar os limites específicos aprovados para verificação de e-mail e recuperação de senha (3/h por conta e 10/h por IP), independentes da sequência de login.
- O rate limiting geral aprovado (100 requisições/minuto/IP) permanece independente. A admissão Argon2id inicial está definida no ADR-0017; validação de carga e calibração em runtime representativo permanecem pendentes.

### Alertas — política separada

Permanecem válidos, sem alterar a progressão acima:
- 5 tentativas negadas em 5 minutos: alerta.
- 10 tentativas negadas em 15 minutos: alerta de prioridade elevada.
- Contagem independente por usuário e por IP; persistência no PostgreSQL e consulta na área administrativa, sem notificações externas no MVP.

Os limiares de alerta não são limiares de bloqueio.

### Estado da implementação

As decisões sobre efeito da penalidade, atraso progressivo, admissão Argon2id, normalização IPv4/IPv6, proxy confiável, HMAC/rotação, retenção/limpeza e limites específicos de verificação/recuperação foram aprovadas e consolidadas nesta ADR e nas ADRs relacionadas. A normalização IPv4/IPv6, derivação HMAC e resolução de IP via middleware HTTP estão parcialmente implementadas na branch da FEAT-003; contadores, eventos, penalidades, alertas e integração ao login ainda não foram implementados. Testes da branch, parâmetros operacionais de timeout/latência do PostgreSQL e observabilidade/auditoria permanecem pendentes.

A política progressiva completa foi aprovada documentalmente; **ainda não está implementada nem testada de ponta a ponta**.


## Registro de implementação da persistência — TASK-016

O schema Prisma e a migration `20261129220000_authentication_session_abuse_persistence` materializam `AuthAttemptState`, `AuthAttemptEvent` e `SecurityAlert`. O estado armazena somente tipo/versão/digest HMAC e os campos de progressão/cadência; eventos individuais registram resultados SUCCESS e INVALID_CREDENTIALS (somente falhas inválidas entram nas contagens) e alertas preservam snapshots HMAC. A janela móvel deverá ser calculada pelos eventos. A aplicação da migration e os testes PostgreSQL ainda estão pendentes; contadores, transações, locks, penalidades, alertas e limpeza não estão funcionais.


## Complemento técnico aprovado — 2026-11-29

O responsável aprovou, para orientar a implementação da proteção progressiva:

- Derivação de identificadores de conta e IP com HMAC-SHA-256, utilizando chaves derivadas separadas por finalidade e segredo fora do banco/repositório.
- Utilização do endereço IPv4/IPv6 exato, sem agrupamento por prefixo nesta etapa.
- Cabeçalhos `Forwarded`/`X-Forwarded-For` somente serão confiáveis quando a conexão vier de proxy explicitamente confiável e configurado; caso contrário, utilizar o endereço remoto observado pelo servidor.
- Em indisponibilidade do PostgreSQL ou impossibilidade de consultar/atualizar os controles obrigatórios com segurança, falhar de forma segura (fail-closed), sem autenticar ignorando a proteção e sem substituir o estado persistente por estado volátil local.

Os detalhes de rotação/versionamento do segredo HMAC, período de compatibilidade, retenção/limpeza, normalização IPv4/IPv6 e limites específicos de verificação/recuperação foram aprovados nos complementos técnicos de 2026-11-29. A implementação e validação permanecem pendentes.


## Complemento técnico aprovado — 2026-11-29 (normalização, retenção e limites auxiliares)

### Identificação e normalização de IP

- Validar endereços com as APIs padrão de rede do Node.js (node:net), rejeitando valores inválidos, identificadores de zona IPv6 e representações ambíguas.
- Persistir IPv4 em representação decimal canônica.
- Persistir IPv6 em representação comprimida e em letras minúsculas.
- Converter endereços IPv4 mapeados em IPv6 (::ffff:x.x.x.x) para a identidade IPv4 correspondente.
- Utilizar o endereço exato, sem agrupamento por prefixo.
- Sem proxy confiável configurado, utilizar exclusivamente o endereço remoto observado na conexão.
- Confiar em Forwarded/X-Forwarded-For somente quando o peer imediato pertencer a uma lista explícita de proxies/CIDRs confiáveis. Percorrer a cadeia da direita para a esquerda, descartando proxies confiáveis até encontrar o primeiro endereço não confiável.
- Rejeitar cadeias malformadas; limitar o cabeçalho encaminhado a 4 KiB e a cadeia a 10 endereços. Não habilitar confiança indiscriminada em proxies.

### Retenção e limpeza

| Estado/dado | Retenção aprovada |
|---|---|
| Estado de penalidade por conta/IP | Até não existir penalidade ativa e decorrerem 48 horas desde a última falha |
| Eventos individuais de autenticação | 90 dias |
| Alertas de segurança | 180 dias |
| Sessões expiradas ou revogadas | 30 dias após expiração/revogação |
| Tokens de verificação/recuperação utilizados ou expirados | 7 dias após utilização/expiração |
| Auditoria de segurança | 180 dias |

A limpeza será agendada, executada em lotes limitados e sem bloquear autenticação. Estados com penalidade ativa não poderão ser removidos. Falhas de limpeza não podem antecipar exclusões. A retenção deve preservar a janela móvel de 15 minutos, a progressão de 24 horas e a migração HMAC. A chave HMAC anterior permanece disponível até não haver registros dependentes dela, respeitando o mínimo de 24 horas definido no ADR-0018. Logs e auditoria não armazenarão senhas, tokens originais, e-mails ou IPs brutos.

### Limites específicos de verificação e recuperação

| Operação | Limite por conta/endereço | Limite por IP |
|---|---:|---:|
| Solicitar/reemitir verificação de e-mail | 3 por hora | 10 por hora |
| Solicitar recuperação de senha | 3 por hora | 10 por hora |

Os limites são independentes da penalidade de login. Contadores serão persistidos no PostgreSQL e associados a identificadores HMAC. Respostas serão genéricas e não revelarão a existência, estado de verificação ou elegibilidade da conta. A emissão de token continuará invalidando o token anterior do mesmo fluxo. Falha em controles obrigatórios ou indisponibilidade do PostgreSQL resulta em fail-closed.

Essas decisões são aprovadas documentalmente, mas ainda não implementadas nem testadas.
