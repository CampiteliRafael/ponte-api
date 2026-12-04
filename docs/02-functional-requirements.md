# Requisitos Funcionais

> Status: em elaboração  
> Projeto: desafio técnico — Desenvolvedor Full Stack Júnior  
> Documento complementar à [Definição do Produto](./01-product-definition.md).

## 1. Solicitações de serviço

### 1.0. Classificação de escopo

Todos os requisitos desta seção fazem parte do **MVP**. Solicitações são o ponto de entrada do fluxo de contratação; sem elas, clientes não conseguem descrever a necessidade e prestadores não conseguem enviar propostas.

| Funcionalidade | Escopo | Observação |
|---|---|---|
| Criar, listar e consultar solicitações conforme o papel | MVP | Cliente acessa as próprias; prestador consulta as abertas disponíveis. |
| Categorias predefinidas e filtro por categoria | MVP | Inclui a categoria OTHER. |
| Modalidade presencial/remota e localização condicional | MVP | Cidade e estado obrigatórios para presencial. |
| Campos obrigatórios e prazo desejado de execução | MVP | Prazo desejado é distinto da validade da solicitação. |
| Anexos opcionais de referência | MVP | Devem ter validação de tipo/tamanho e acesso autorizado. |
| Estados OPEN, CONTRACTED, CANCELLED e EXPIRED | MVP | Inclui transições e bloqueios de operações incompatíveis. |
| Validade padrão de sete dias e expiração automática | MVP | Expiração impede novas propostas e aceitação. |
| Cancelamento antes da contratação | MVP | Preserva registro e histórico; não há exclusão definitiva. |
| Proteção de endereço e dados privados | MVP | Endereço completo não é público; compartilhamento somente quando necessário após contratação. |


### 1.1. Atores

- **Cliente:** cria, consulta e acompanha suas próprias solicitações.
- **Prestador:** consulta solicitações abertas e envia propostas.

### 1.2. Requisitos

| ID | Requisito | Prioridade |
|---|---|---|
| RF-001 | O cliente deve conseguir criar uma solicitação informando os dados necessários para descrever o serviço desejado. | Essencial |
| RF-002 | O cliente deve conseguir listar e consultar somente as próprias solicitações. | Essencial |
| RF-003 | O prestador deve conseguir listar e consultar solicitações abertas disponíveis para propostas. | Essencial |
| RF-004 | O sistema deve impedir que uma solicitação encerrada receba novas propostas. | Essencial |
| RF-005 | Quando uma proposta for aceita, o sistema deve alterar a solicitação para contratada e impedir que outras propostas sejam aceitas para ela. | Essencial |
| RF-006 | O cliente deve conseguir cancelar uma solicitação antes da contratação, preservando seu histórico e encerrando as propostas pendentes associadas. | Essencial |
| RF-013 | O cliente deve selecionar uma categoria ao criar uma solicitação de serviço. | Essencial |
| RF-014 | O prestador deve conseguir filtrar solicitações abertas por categoria. | Essencial |
| RF-015 | O cliente deve informar a modalidade de atendimento da solicitação: presencial ou remoto. | Essencial |
| RF-016 | Para solicitações presenciais, o cliente deve informar cidade e estado onde o serviço será realizado. | Essencial |
| RF-017 | O prestador deve conseguir consultar a modalidade e a localização informadas na solicitação antes de enviar uma proposta. | Essencial |
| RF-018 | O sistema deve encerrar automaticamente solicitações abertas que atinjam seu prazo de validade sem contratação. | Essencial |
| RF-020 | O cliente deve poder anexar fotos ou documentos de referência opcionais à solicitação. | Desejável |

### 1.3. Categorias iniciais de serviço

A plataforma começará com as seguintes categorias:

| Identificador | Categoria |
|---|---|
| `TECHNOLOGY` | Tecnologia e informática |
| `HOME_REPAIRS` | Reformas e reparos |
| `CLEANING_MAINTENANCE` | Limpeza e manutenção |
| `DESIGN_COMMUNICATION` | Design e comunicação |
| `LESSONS_CONSULTING` | Aulas e consultoria |
| `OTHER` | Outros serviços |

- Cada solicitação deverá pertencer a uma única categoria.
- As categorias serão opções predefinidas pela plataforma no MVP.
- A categoria `OTHER` permitirá registrar solicitações que não se encaixem nas demais opções.
- O prestador poderá filtrar solicitações abertas por categoria.

### 1.4. Modalidade e localização do serviço

| Campo | Regra |
|---|---|
| Modalidade | Obrigatória; valores `IN_PERSON` (presencial) ou `REMOTE` (remoto). |
| Cidade | Obrigatória para atendimento presencial. |
| Estado | Obrigatório para atendimento presencial. |

- Para serviços presenciais, a cidade e o estado identificam o local de realização do serviço.
- Para serviços remotos, cidade e estado não serão obrigatórios.
- O prestador deverá visualizar a modalidade e, quando aplicável, a cidade e o estado antes de enviar uma proposta.
- O endereço completo do cliente não será exibido publicamente na solicitação; eventuais detalhes de endereço deverão ser compartilhados somente quando necessários e após a contratação, respeitando as permissões e regras de privacidade da plataforma.

### 1.5. Informações da solicitação

A criação de uma solicitação deverá contemplar os seguintes campos:

| Campo | Obrigatoriedade / regra |
|---|---|
| Título | Obrigatório. |
| Descrição detalhada | Obrigatória; deve explicar o serviço desejado. |
| Categoria | Obrigatória; deve utilizar uma das categorias predefinidas. |
| Modalidade | Obrigatória: presencial (`IN_PERSON`) ou remoto (`REMOTE`). |
| Cidade e estado | Obrigatórios para modalidade presencial; opcionais para remoto. |
| Prazo desejado para execução | Obrigatório; representa a expectativa do cliente para a realização do serviço e é diferente dos 7 dias de validade da solicitação. |
| Anexos | Opcionais; fotos ou documentos que ajudem a explicar o serviço. |

### 1.6. Estados da solicitação

| Estado | Significado |
|---|---|
| `OPEN` | Solicitação aberta, disponível para receber propostas. |
| `CONTRACTED` | Uma proposta foi aceita e a contratação foi criada. |
| `CANCELLED` | Solicitação cancelada pelo cliente. |
| `EXPIRED` | Solicitação expirou sem contratação. |

### 1.7. Regras de negócio

- Uma solicitação começa no estado `OPEN`.
- Somente solicitações `OPEN` podem receber propostas.
- Ao aceitar uma proposta, a solicitação passa para `CONTRACTED`.
- Uma solicitação `CONTRACTED`, `CANCELLED` ou `EXPIRED` não pode receber novas propostas nem ter outra proposta aceita.
- A aceitação de uma proposta e a atualização da solicitação devem ocorrer de forma consistente, evitando que duas propostas da mesma solicitação sejam aceitas simultaneamente.
- Uma solicitação terá prazo padrão de validade de 7 dias, contado a partir de sua publicação.
- O cliente poderá cancelar a solicitação antes do fim desse prazo, desde que ainda não exista contratação.
- Não será permitida a exclusão definitiva de solicitações pelo cliente; o encerramento deverá ocorrer por cancelamento, preservando o registro e seu histórico para consulta e auditoria conforme as permissões aplicáveis.
- Se nenhuma proposta for aceita até o fim dos 7 dias, a solicitação deverá passar automaticamente para `EXPIRED`.
- O sistema deverá impedir o envio e a aceitação de propostas após a expiração.
- O cancelamento de uma solicitação pelo cliente só será permitido antes da contratação; após a contratação, aplicam-se os fluxos de cancelamento e ocorrência definidos na seção 6.

## 2. Propostas

### 2.0. Classificação de escopo

Todos os requisitos desta seção fazem parte do **MVP**. O fluxo de propostas conecta a solicitação do cliente à contratação e ao pagamento.

| Funcionalidade | Escopo | Observação |
|---|---|---|
| Enviar proposta para solicitação aberta | MVP | Somente para solicitação no estado OPEN e prestador elegível. |
| Informações da proposta | MVP | Valor total, descrição do serviço e prazo estimado obrigatórios; observações opcionais. |
| Consultar propostas | MVP | Cliente consulta propostas de suas solicitações; prestador consulta as próprias. |
| Aceitar ou recusar proposta | MVP | Somente o cliente responsável pela solicitação. |
| Retirar proposta pendente | MVP | Somente o prestador autor, enquanto PENDING. |
| Editar proposta pendente | MVP | Enquanto a solicitação permanecer OPEN, preservando versões anteriores. |
| Estados e transições da proposta | MVP | Inclui PENDING, ACCEPTED, REJECTED, WITHDRAWN, CANCELLED e EXPIRED. |
| Limite de proposta ativa por prestador e solicitação | MVP | Um prestador não mantém mais de uma proposta PENDING ou ACCEPTED na mesma solicitação. |
| Reenvio após retirada | MVP | Permitido se a solicitação continuar OPEN. |
| Aceitação exclusiva e rejeição das demais propostas pendentes | MVP | Operação atômica para impedir contratações concorrentes. |
| Criação da contratação após aceitação | MVP | Cria contratação em AWAITING_INITIAL_PAYMENT. |
| Prazo de 24 horas para pagamento do sinal | MVP | Se não confirmado, aplicar regras de cancelamento e eventual reabertura da solicitação dentro da validade original. |
| Expiração/cancelamento das propostas relacionadas | MVP | Sincronizada com expiração ou cancelamento da solicitação e com as regras da contratação. |
| Histórico de versões | MVP | Registrar alterações com valores anteriores/novos e data/hora. |


### 2.1. Requisitos

| ID | Requisito | Prioridade |
|---|---|---|
| RF-007 | O prestador deve conseguir enviar uma proposta para uma solicitação que esteja aberta. | Essencial |
| RF-008 | A proposta deve conter valor total, descrição do serviço proposto e prazo estimado. | Essencial |
| RF-019 | O prestador deve poder incluir observações adicionais opcionais em uma proposta. | Desejável |
| RF-009 | O prestador deve conseguir consultar as propostas que enviou e seus respectivos estados. | Essencial |
| RF-010 | O cliente deve conseguir consultar as propostas recebidas em suas solicitações. | Essencial |
| RF-011 | O cliente deve conseguir aceitar ou recusar uma proposta pendente de sua própria solicitação. | Essencial |
| RF-012 | O prestador deve conseguir retirar uma proposta enquanto ela estiver pendente. | Essencial |
| RF-021 | O sistema deve permitir apenas uma proposta pendente ou aceita por prestador em cada solicitação; após retirar uma proposta pendente, o prestador poderá enviar outra para a mesma solicitação. | Essencial |

### 2.2. Informações da proposta

| Campo | Obrigatoriedade / regra |
|---|---|
| Valor total | Obrigatório; representa o preço total proposto pelo prestador. |
| Descrição do serviço proposto | Obrigatória; descreve o que será realizado. |
| Prazo estimado para conclusão | Obrigatório. |
| Observações adicionais | Opcionais. |

O sinal e o saldo serão calculados automaticamente pelo sistema como 50% do valor total aceito, conforme as regras de pagamento.

### 2.3. Estados da proposta

| Estado | Significado |
|---|---|
| `PENDING` | Proposta enviada, aguardando decisão do cliente. |
| `ACCEPTED` | Proposta aceita pelo cliente. |
| `REJECTED` | Proposta recusada pelo cliente ou automaticamente encerrada após outra proposta ser aceita. |
| `WITHDRAWN` | Proposta retirada pelo prestador antes da decisão do cliente. |
| `CANCELLED` | Proposta encerrada em razão do cancelamento da solicitação ou da contratação correspondente, conforme o caso. |
| `EXPIRED` | Proposta pendente encerrada porque a solicitação atingiu o prazo de validade sem contratação. |

### 2.4. Regras de negócio

- Uma proposta só pode ser criada para uma solicitação no estado `OPEN`.
- Cada prestador poderá manter apenas uma proposta ativa (`PENDING` ou `ACCEPTED`) por solicitação.
- Se retirar uma proposta `PENDING`, o prestador poderá enviar uma nova proposta para a mesma solicitação, desde que ela continue `OPEN`.
- Propostas retiradas permanecerão no histórico e não poderão ser reativadas; uma nova tentativa deverá gerar um novo registro.
- Uma proposta começa no estado `PENDING`.
- Somente o cliente proprietário da solicitação pode aceitar ou recusar suas propostas.
- Somente o prestador autor da proposta pode retirá-la.
- A retirada só é permitida enquanto ela estiver no estado `PENDING`.
- O prestador poderá editar uma proposta enquanto ela estiver `PENDING` e a solicitação correspondente continuar `OPEN`.
- Cada edição deverá atualizar a versão vigente apresentada ao cliente e preservar o histórico das alterações, incluindo os dados anteriores, os dados atualizados e a data/hora da edição.
- Propostas nos estados `ACCEPTED`, `REJECTED`, `WITHDRAWN`, `CANCELLED` ou `EXPIRED` não poderão ser editadas.
- Quando uma proposta for aceita, todas as demais propostas `PENDING` da mesma solicitação passam automaticamente para `REJECTED`.
- Uma proposta aceita, recusada ou retirada não pode voltar ao estado `PENDING`.
- Uma proposta aceita poderá passar para `CANCELLED` quando a contratação correspondente for cancelada conforme as regras de negócio; a transição deverá permanecer registrada no histórico.
- Uma proposta `PENDING` permanecerá válida enquanto a solicitação correspondente estiver `OPEN`, respeitando o prazo original de validade de 7 dias da solicitação; não haverá um prazo de validade independente para cada proposta.
- Quando a solicitação passar para `EXPIRED` por término do prazo de validade, todas as propostas `PENDING` associadas deverão passar para `EXPIRED`.
- Quando o cliente cancelar uma solicitação ainda sem contratação, todas as propostas `PENDING` associadas deverão passar para `CANCELLED`.
- Quando uma proposta for aceita, as demais propostas `PENDING` da mesma solicitação passarão para `REJECTED`, conforme regra já definida.
- O prestador poderá retirar sua proposta enquanto ela estiver `PENDING` e a solicitação continuar `OPEN`; a proposta retirada permanecerá no histórico como `WITHDRAWN`.
- Uma proposta aceita não pode ser alterada ou retirada.
- A aceitação da proposta, a mudança da solicitação para `CONTRACTED` e a rejeição das demais propostas devem ser realizadas de forma atômica, evitando estados inconsistentes e contratações duplicadas.

## 3. Contratação e execução do serviço

### 3.0. Classificação de escopo

Todos os requisitos desta seção fazem parte do **MVP**. A contratação coordena a execução do serviço e as duas etapas de pagamento, mantendo seus estados independentes dos estados das transações.

| Funcionalidade | Escopo | Observação |
|---|---|---|
| Criar contratação após aceitar proposta | MVP | Estado inicial AWAITING_INITIAL_PAYMENT. |
| Aguardar confirmação do sinal | MVP | Prazo de 24 horas desde a aceitação; consultar/reconciliar gateway antes de cancelar por prazo. |
| Cancelar por ausência de confirmação do sinal | MVP | Cancelar contratação e proposta relacionada; reabrir solicitação somente se ainda estiver dentro dos sete dias originais. |
| Iniciar execução após sinal confirmado | MVP | Estado passa para IN_PROGRESS; não basta uma confirmação do front-end. |
| Registrar conclusão pelo prestador | MVP | Somente o prestador participante, enquanto IN_PROGRESS. |
| Disponibilizar pagamento final após conclusão | MVP | Estado de contratação passa a aguardar pagamento final. |
| Prazo de 24 horas para pagamento final | MVP | Atraso não cancela automaticamente a contratação; permanece pendente e gera notificação. |
| Confirmar quitação após as duas etapas pagas | MVP | Estado PAID somente quando sinal e saldo estiverem confirmados. |
| Estados e transições da contratação | MVP | Inclui AWAITING_INITIAL_PAYMENT, IN_PROGRESS, COMPLETED, AWAITING_FINAL_PAYMENT, PAID e CANCELLED, respeitando a semântica definida. |
| Permissões e integridade do fluxo | MVP | Somente participantes autorizados executam ações; transições validadas no back-end. |
| Cancelamentos e ocorrências | MVP | Aplicar políticas definidas na seção 6, sem presumir reembolso antes da confirmação do gateway. |
| Separação entre contratação e pagamentos | MVP | A contratação não substitui nem agrega os estados individuais das transações. |


### 3.1. Estados da contratação

| Estado | Significado |
|---|---|
| `AWAITING_INITIAL_PAYMENT` | Proposta aceita; contratação criada e aguardando a confirmação do pagamento do sinal. |
| `IN_PROGRESS` | Pagamento inicial confirmado; serviço autorizado para execução. |
| `COMPLETED` | Prestador informou que concluiu o serviço. |
| `AWAITING_FINAL_PAYMENT` | Serviço concluído e pagamento do saldo disponibilizado ao cliente. |
| `PAID` | Pagamentos inicial e final confirmados; contratação financeiramente quitada. |
| `CANCELLED` | Contratação cancelada conforme as regras de negócio, incluindo a falta de confirmação do pagamento inicial dentro do prazo. |

### 3.2. Regras de negócio

- A aceitação de uma proposta cria uma contratação no estado `AWAITING_INITIAL_PAYMENT`.
- O cliente terá 24 horas, contadas a partir da aceitação da proposta, para que o pagamento inicial seja confirmado pelo gateway.
- Se o pagamento inicial não for confirmado dentro das 24 horas, a contratação deverá ser cancelada automaticamente e a proposta correspondente passará para `CANCELLED`.
- Após esse cancelamento, a solicitação voltará para `OPEN` somente se ainda estiver dentro do prazo original de validade de 7 dias; caso contrário, deverá permanecer ou passar para `EXPIRED`.
- As demais propostas anteriormente recusadas permanecerão `REJECTED` e não serão reabertas.
- Se a solicitação voltar para `OPEN`, os prestadores poderão enviar novas propostas, respeitando as regras de uma proposta ativa por prestador e o prazo original da solicitação.
- A contratação só passa para `IN_PROGRESS` depois que o gateway confirmar o pagamento do sinal.
- O prestador só pode iniciar a execução quando a contratação estiver em `IN_PROGRESS`.
- O prestador pode informar a conclusão do serviço quando a contratação estiver em `IN_PROGRESS`.
- Ao registrar a conclusão, a contratação passa por `COMPLETED` e fica apta a disponibilizar a cobrança final, passando para `AWAITING_FINAL_PAYMENT`.
- O pagamento final só pode ser iniciado depois da conclusão do serviço.
- O cliente terá 24 horas, contadas a partir da disponibilização da cobrança final após a conclusão do serviço, para realizar o pagamento.
- Se o pagamento final não for confirmado dentro das 24 horas, a contratação permanecerá em `AWAITING_FINAL_PAYMENT`, com o saldo registrado como pendente; não haverá cancelamento automático da contratação, pois o serviço já foi concluído.
- O sistema deverá notificar o cliente sobre a pendência do pagamento final e manter o registro no histórico da contratação.
- O término do prazo de 24 horas não representa confirmação de falha, cancelamento ou quitação do pagamento; o estado deverá ser reconciliado com o gateway.
- A contratação só passa para `PAID` quando os dois pagamentos estiverem confirmados pelo gateway.
- A interface não pode, por si só, determinar que um pagamento foi realizado; a confirmação deve vir de uma fonte confiável do gateway, conforme o mecanismo de integração escolhido.
- As regras de cancelamento e seus efeitos sobre pagamentos já realizados serão definidas separadamente.

### 3.3. Separação entre contratação e pagamentos

- O estado da contratação representa a etapa do serviço e seu ciclo de vida.
- Cada etapa financeira (sinal e saldo) terá seu próprio registro de pagamento e estado independente.
- A contratação não será considerada quitada apenas porque o pagamento inicial foi confirmado.
- Não haverá divisão automática de valores, carteira ou custódia de recursos no escopo definido até aqui.

## 4. Pagamentos e transações

### 4.0. Classificação de escopo

Todos os requisitos desta seção fazem parte do **MVP**. A integração efetiva com um gateway em ambiente de sandbox/staging é parte central do desafio e necessária para validar o ciclo de contratação e pagamento.

| Funcionalidade | Escopo | Observação |
|---|---|---|
| Integração com gateway Juntos Se Faz (Staging) | MVP | Gateway selecionado; token de Staging obtido. A API documenta operações simuladas, sem persistência ou movimentação financeira. |
| Pagamentos independentes INITIAL e FINAL | MVP | Cada etapa possui registro e referência próprios. |
| Cálculo de sinal e saldo de 50% | MVP | Valores em centavos inteiros; sinal arredondado para baixo e saldo como diferença exata. |
| PIX e cartão de crédito à vista | MVP | Disponibilidade condicionada aos métodos suportados pelo gateway escolhido. |
| Criação e consulta de transações | MVP | Inclui estados e reconciliação com o gateway. |
| Tentativas rastreáveis e prevenção de duplicidade | MVP | Uma tentativa ativa por etapa; reconciliar tentativa anterior antes de nova tentativa. |
| Confirmação confiável e processamento idempotente | MVP | Webhooks quando suportados; caso contrário, consulta à API ou mecanismo compatível documentado. |
| Prazos e expiração | MVP | Regras internas não substituem a confirmação do estado real no gateway. |
| Histórico financeiro para cliente e prestador | MVP | Acesso restrito às contratações das quais participam. |
| Segurança de dados financeiros | MVP | Não armazenar nem expor dados sensíveis de cartão ou credenciais do gateway. |
| Reembolsos, cancelamentos e disputas | MVP | Conforme políticas aprovadas e capacidades efetivas do gateway; confirmar conclusão somente após retorno confiável. |
| Parcelamento de cartão | Fora do MVP | Cartão somente à vista. |

A integração deverá manter credenciais fora do código-fonte, utilizar variáveis de ambiente e documentar a configuração do sandbox. Não se deve simular confirmação financeira como se fosse retorno real do gateway.


### 4.1. Etapas de pagamento

Cada contratação terá dois pagamentos independentes, calculados a partir do valor total aceito na proposta:

| Etapa | Identificador | Valor |
|---|---|---|
| Sinal | `INITIAL` | 50% do valor total |
| Saldo | `FINAL` | 50% do valor total |

Cada etapa terá seu próprio registro, identificador interno e referência da transação no gateway, quando disponível.

### 4.2. Formas de pagamento do MVP

- O cliente poderá escolher PIX ou cartão de crédito em cada etapa de pagamento (`INITIAL` e `FINAL`).
- A forma de pagamento escolhida para o sinal não precisa ser a mesma escolhida para o saldo.
- O pagamento com cartão de crédito será à vista; parcelamento não fará parte do MVP.
- A disponibilidade efetiva de PIX e cartão, bem como as instruções e os estados específicos de cada método, deverá ser validada conforme os recursos do gateway escolhido.

### 4.3. Histórico financeiro da contratação

- O cliente e o prestador poderão consultar o histórico financeiro das contratações das quais participam, respeitando as permissões de cada papel.
- O histórico deverá apresentar o valor total contratado, os valores do sinal e do saldo e o estado de cada etapa.
- Para cada pagamento, deverão ser exibidos o método utilizado, a data e o horário das transações e o histórico de tentativas e respectivos resultados.
- O cliente poderá consultar somente os dados financeiros de suas próprias contratações; o prestador poderá consultar somente os dados relacionados às contratações em que atua.
- O histórico não deverá expor dados sensíveis do cartão, como número completo, código de segurança ou credenciais financeiras, nem dados de autenticação do gateway.

### 4.4. Estados do pagamento

| Estado | Significado |
|---|---|
| `PENDING` | Pagamento criado e aguardando processamento ou ação do pagador. |
| `PROCESSING` | Gateway informou que a transação está em processamento. |
| `PAID` | Pagamento confirmado por fonte confiável do gateway. |
| `FAILED` | Tentativa de pagamento não foi aprovada ou falhou. |
| `CANCELLED` | Pagamento cancelado conforme suporte e regras do gateway. |
| `EXPIRED` | Prazo de pagamento expirou, conforme informação do gateway ou regra definida pelo sistema. |

### 4.5. Regras de negócio

- O pagamento inicial deve ser criado após a aceitação da proposta.
- O prazo de 24 horas para confirmação do pagamento inicial começa no momento da aceitação da proposta.
- Ao atingir o prazo sem confirmação, o sistema deverá encerrar a tentativa de pagamento conforme o suporte do gateway, cancelar a contratação e atualizar a proposta correspondente para `CANCELLED`.
- A expiração do prazo interno não poderá ser tratada como confirmação de falha ou cancelamento no gateway sem que o estado da transação seja verificado; a integração deverá reconciliar a situação para evitar pagamentos tardios ou estados financeiros inconsistentes.
- O pagamento final só pode ser criado ou disponibilizado após a conclusão do serviço.
- O prazo de 24 horas para pagamento final começa quando a cobrança é disponibilizada ao cliente após a conclusão do serviço.
- Se o prazo terminar sem confirmação, o pagamento permanecerá pendente e a contratação continuará em `AWAITING_FINAL_PAYMENT`; o sistema deverá notificar o cliente, sem cancelar automaticamente a contratação.
- O término do prazo interno deverá ser tratado separadamente do estado informado pelo gateway, sem marcar o pagamento como `FAILED`, `CANCELLED`, `EXPIRED` ou `PAID` sem evidência confiável.
- Os valores deverão ser armazenados e calculados em centavos, utilizando representação inteira para evitar imprecisão de ponto flutuante.
- O valor do sinal (`INITIAL`) corresponderá a 50% do valor total, arredondado para baixo ao centavo inteiro mais próximo; o saldo (`FINAL`) corresponderá ao valor total menos o sinal, absorvendo eventual centavo residual.
- A soma do sinal e do saldo deverá ser sempre exatamente igual ao valor total da proposta aceita.
- Uma falha no pagamento inicial não autoriza o início do serviço.
- Em caso de falha ou expiração de uma tentativa, o cliente poderá iniciar uma nova tentativa para a mesma etapa de pagamento, sem precisar aceitar novamente a proposta ou criar outra contratação.
- Cada tentativa deverá possuir registro e identificador próprios, preservando o histórico das tentativas anteriores.
- Para cada etapa (`INITIAL` ou `FINAL`), somente uma tentativa poderá permanecer ativa por vez.
- Uma nova tentativa não deve criar uma contratação duplicada nem permitir que a mesma etapa seja contabilizada mais de uma vez.
- Antes de permitir uma nova tentativa, o sistema deverá verificar ou reconciliar o estado da tentativa anterior com o gateway, quando necessário. Se uma tentativa anterior for confirmada posteriormente, o sistema deverá reconhecer o pagamento e impedir uma cobrança duplicada.
- O estado `PAID` só pode ser atribuído após confirmação confiável do gateway, nunca por uma ação direta do cliente no front-end.
- A confirmação deve ser processada de forma idempotente: notificações repetidas do gateway não podem duplicar efeitos ou registros financeiros.
- A contratação só passa para `IN_PROGRESS` quando o pagamento `INITIAL` estiver confirmado.
- A contratação só passa para `PAID` quando os pagamentos `INITIAL` e `FINAL` estiverem confirmados.
- O mecanismo de confirmação (webhook, consulta à API ou combinação) será definido após a análise da documentação do gateway escolhido.
- O tratamento de reembolsos, disputas e cancelamentos após pagamento será especificado separadamente, considerando os recursos do gateway.

### 4.6. Integração com o Juntos Se Faz Gateway — Staging

O Juntos Se Faz Gateway foi selecionado para a demonstração técnica do MVP. O token de API de Staging já foi obtido. A integração será realizada exclusivamente no ambiente Staging, sem movimentação de dinheiro real.

A documentação oficial descreve o Staging como um ambiente de operações simuladas e sem persistência. Assim, a integração permitirá validar comunicação HTTP autenticada, envio de dados, interpretação de respostas e tratamento de erros, mas não comprovará processamento financeiro real.

| Item | Informação documentada | Situação no projeto |
|---|---|---|
| Base URL | `https://www.juntosefaz.com.br/gateway/api/v1` | Documentada |
| Autenticação | `Authorization: Bearer <token>` | Token de Staging obtido; configurar localmente |
| Formato | JSON | Documentado |
| Limite | 120 requisições por minuto por IP | Documentado; respeitar no cliente |
| Criação | `POST /payments` | Operação simulada; validar chamada autenticada |
| Listagem | `GET /payments` | Retorna dados demonstrativos, não histórico persistido |
| Consulta por ID | `GET /payments/:id` | Resposta demonstrativa; não recupera a criação anterior |
| Estados de criação | `pending`, `approved`, `declined`, `failed` | Simulados por parâmetro na criação |
| Ações | `approve`, `decline`, `cancel`, `refund`, `expire` | Simuladas; não validam transições nem persistem alterações |
| PIX | Pode retornar `pix_code` | Código explicitamente não pagável |
| Webhooks | Existe recurso `webhooks` na API | Não há comprovação documental de entrega automática, assinatura ou retry |
| Reembolsos | Existe recurso `refunds` e ação simulada | Não comprova estorno financeiro real |

Referências oficiais consultadas:

- [Documentação da API v1](https://www.juntosefaz.com.br/gateway/docs)
- [Página do Gateway Staging](https://www.juntosefaz.com.br/gateway)

#### 4.6.1. Fluxo de integração previsto

O backend será o único componente autorizado a se comunicar com o gateway. A autenticação deverá utilizar o cabeçalho Bearer e a variável de ambiente `JUNTOS_SE_FAZ_API_TOKEN`. O token não poderá ser exposto ao frontend, versionado, incluído em logs ou exemplos reais.

A integração inicial utilizará `POST /payments`. A aplicação enviará valor, moeda, referência própria e método, após validar os dados internamente. A resposta deverá ser validada e armazenada junto à tentativa de pagamento.

Cada contratação continuará gerando duas etapas independentes:

- `INITIAL`: 50% do valor total, após a aceitação da proposta.
- `FINAL`: 50% restantes, após a conclusão do serviço.

A aplicação deverá persistir os pagamentos e tentativas em seu próprio banco. Como a API Staging não persiste os recursos, as consultas externas não poderão ser utilizadas como fonte de histórico ou reconciliação financeira. Os identificadores retornados serão armazenados como referências técnicas, sem presumir que representem recursos recuperáveis.

#### 4.6.2. Interpretação dos estados e evidências

A API permite solicitar estados simulados na criação, incluindo `pending`, `approved`, `declined` e `failed`. A resposta inclui `environment: "staging"` e `simulated: true`. A aplicação deverá preservar essa informação e deixar explícito que qualquer aprovação é simulada.

A API também documenta ações como aprovação, recusa, cancelamento, expiração e reembolso. Essas operações não verificam o estado anterior nem persistem alterações. Por isso, os testes do domínio deverão verificar as regras de transição no backend da aplicação, sem confiar na API simulada para impor essas regras.

O retorno do navegador ou uma ação direta do usuário nunca poderá alterar o estado financeiro interno. No ambiente atual, uma resposta simulada poderá atualizar somente um fluxo de demonstração explicitamente identificado como Staging/simulado, nunca ser apresentada como pagamento real.

#### 4.6.3. Webhooks e reembolsos

Embora exista um recurso chamado `webhooks`, a documentação consultada descreve operações genéricas simuladas e não comprova envio automático de eventos para uma URL externa, validação de assinatura ou política de reenvio. Portanto, webhooks reais do gateway permanecem não comprovados e não serão descritos como implementados. O endpoint receptor e o processamento idempotente poderão ser cobertos por testes locais controlados, devidamente identificados.

As operações de reembolso também são simuladas e não comprovam estorno de dinheiro. A aplicação deverá manter o estado de solicitação de reembolso separado da confirmação de conclusão, e nunca registrar um estorno como financeiramente concluído com base apenas na resposta simulada.

#### 4.6.4. Segurança, validação e limitações conhecidas

- O token será configurado exclusivamente no backend por variável de ambiente.
- O arquivo `.env.example` conterá somente um placeholder, sem credenciais reais.
- A aplicação validará rigorosamente os dados de entrada, pois a API documenta validação limitada e campos permissivos.
- O cliente HTTP deverá tratar erros HTTP, indisponibilidade, timeout e limite de requisições.
- O limite documentado é de 120 requisições por minuto por IP.
- Dados fictícios deverão ser utilizados em todas as chamadas de Staging.
- O código Pix retornado é explicitamente não pagável.
- A API não persiste recursos, não fornece reconciliação de transações reais e não comprova entrega automática de webhooks.
- Os resultados de Staging deverão ser registrados como simulados em logs técnicos sanitizados e na documentação de testes.

Com o token disponível, a validação técnica deverá começar por uma chamada autenticada de leitura e seguir para a criação de pagamentos simulados, verificação dos estados e tratamento de erros. Evidências deverão conter requisições e respostas sanitizadas, sem qualquer segredo.

A integração será considerada validada para fins de demonstração técnica quando houver chamadas autenticadas bem-sucedidas, tratamento correto das respostas simuladas e persistência independente do histórico no banco da aplicação. Isso não equivale a validar pagamentos reais.

## 5. Autenticação e papéis de usuário

### 5.0. Classificação de escopo

Os requisitos desta seção fazem parte do **MVP**, pois cadastro, identidade, autorização e gestão de perfil são necessários para executar os fluxos da plataforma com segurança.

| Funcionalidade | Escopo | Observação |
|---|---|---|
| Cadastro de clientes e prestadores | MVP | Cadastro público com escolha de um único papel. |
| Autenticação e segurança de sessão | MVP | Inclui logout, expiração, renovação segura e limitação de tentativas. |
| Verificação de e-mail | MVP (simulação) | Fluxo demonstrativo desativado: sem envio, sem links/tokens disponibilizados e sem alteração real do estado de verificação. |
| Recuperação de senha | MVP (simulação) | Fluxo demonstrativo desativado: sem envio, sem links/tokens disponibilizados e sem redefinição real de senha. |
| Perfil do prestador e edição | MVP | Inclui ativação e desativação do perfil público. |
| Busca e consulta de prestadores | MVP | Necessária para o cliente localizar prestadores. |
| Encerramento de conta e tratamento de dados | MVP | Respeita obrigações em andamento, retenção necessária e privacidade. |
| Provisionamento e gestão de contas administrativas | MVP | Acesso restrito e auditado; sem cadastro público de administradores. |
| Integração real com provedor de e-mail | Evolução futura | Não será implementada nesta versão. |

**Regra de cadastro administrativo:** não haverá cadastro público de contas ADMIN ou SUPER_ADMIN. A primeira conta SUPER_ADMIN deverá ser provisionada por procedimento seguro no ambiente de implantação; novas contas administrativas serão criadas somente por um SUPER_ADMIN autorizado, conforme as regras de administração já aprovadas.

Os fluxos de verificação de e-mail e recuperação de senha serão somente demonstrativos nesta entrega. Não poderão emitir ou disponibilizar links/tokens, enviar mensagens, confirmar e-mail ou redefinir senha. A interface deverá identificá-los como simulação/desativados e não poderá sugerir que a operação foi concluída. A ausência de verificação de e-mail não restringe cadastro, autenticação, acesso à conta ou uso das funcionalidades da plataforma; `emailVerifiedAt = null` é um estado permitido e não constitui condição de bloqueio.


### 5.1. Tipos de conta

A plataforma terá dois tipos distintos de conta:

| Papel | Finalidade |
|---|---|
| `CLIENT` | Conta criada para contratar serviços. |
| `PROVIDER` | Conta criada para oferecer e executar serviços. |

### 5.2. Dados de cadastro

O cadastro público deverá solicitar os seguintes dados conforme o papel escolhido:

| Campo | Cliente (CLIENT) | Prestador (PROVIDER) |
|---|---|---|
| Nome completo | Obrigatório | Obrigatório |
| E-mail | Obrigatório | Obrigatório |
| Senha | Obrigatória | Obrigatória |
| Nome profissional ou comercial | Não se aplica | Obrigatório |
| Descrição dos serviços oferecidos | Não se aplica | Obrigatória |
| Telefone | Opcional | Opcional |

- O usuário deverá escolher o papel da conta (CLIENT ou PROVIDER) durante o cadastro.
- Os campos específicos do prestador deverão ser exigidos e validados no back-end quando o papel escolhido for PROVIDER.
- Dados de perfil poderão ser apresentados aos demais usuários somente quando necessários ao funcionamento da plataforma, respeitando as regras de privacidade.
- Regras detalhadas de formato, tamanho, unicidade e validação dos campos serão definidas na especificação técnica.

### 5.3. Perfil público do prestador

O perfil público do prestador deverá apresentar informações que ajudem o cliente a conhecer sua atuação antes de aceitar uma proposta:

- Nome profissional ou comercial.
- Descrição dos serviços oferecidos.
- Categorias de serviços atendidas, selecionadas entre as categorias predefinidas da plataforma.
- Cidade e estado de atuação, opcionais.
- Modalidades de atendimento aceitas: presencial, remoto ou ambas.

- O perfil deverá estar associado a uma conta PROVIDER ativa. A ausência de verificação de e-mail (`emailVerifiedAt = null`) não impede a criação, ativação, publicação ou utilização do perfil.
- O prestador poderá atualizar suas informações de perfil; os campos e regras de validação serão definidos na especificação técnica.
- O prestador poderá desativar temporariamente e reativar seu perfil, desde que a conta esteja em situação regular.
- Enquanto o perfil estiver inativo, não deverá aparecer nas buscas públicas e o prestador não poderá enviar novas propostas.
- A desativação não excluirá nem cancelará propostas já enviadas ou contratações existentes; esses registros e seus históricos serão preservados e continuarão sujeitos às regras próprias de cada fluxo.
- O sistema não deverá expor endereço residencial ou outros dados pessoais desnecessários.
- A apresentação do perfil deverá respeitar as permissões e regras de privacidade da plataforma.

### 5.4. Busca de prestadores

- O cliente deverá poder buscar prestadores com perfil público ativo.
- A busca deverá permitir filtros por categoria de serviço, cidade e estado, modalidade de atendimento e nome profissional ou comercial.
- Os filtros de localização deverão considerar cidade e estado informados no perfil do prestador; não será exigido endereço residencial.
- Os resultados deverão apresentar um resumo do perfil do prestador e permitir acessar seu perfil público completo.
- A busca e a consulta de perfis não deverão expor dados pessoais ou informações privadas da conta.
- O back-end deverá validar os parâmetros de busca e retornar somente informações públicas autorizadas.
- Regras de combinação dos filtros, ordenação, limites de página e desempenho serão definidas na especificação técnica, respeitando os requisitos da seção 11.

**Especificação técnica adotada na FEAT-006:** filtros informados são combinados com AND; nome profissional usa correspondência parcial sem diferenciar maiúsculas/minúsculas; cidade e estado usam igualdade sem diferenciar maiúsculas/minúsculas; categoria e modalidade verificam se o valor está entre as opções do perfil. A ordenação padrão é por nome profissional e ID. A paginação usa padrão de 20 e máximo de 100 registros. Resultados públicos não incluem nome civil, e-mail, telefone ou dados de autenticação.

### 5.5. Recuperação de senha

- A interface poderá apresentar a opção de recuperação de senha somente como simulação desativada.
- A simulação não deverá solicitar dados para iniciar um fluxo real, gerar ou disponibilizar links/tokens, enviar mensagens, alterar a senha ou sugerir que a recuperação foi concluída.
- Não haverá endpoint de solicitação, emissão, reenvio ou consumo de token de recuperação nesta entrega.
- A ativação de recuperação real dependerá de decisão futura e de implementação própria, incluindo controles de abuso e invalidação de sessões.

### 5.6. Verificação de endereço de e-mail

- A interface poderá apresentar o estado de verificação somente como simulação desativada.
- A simulação não deverá gerar ou disponibilizar links/tokens, enviar mensagens, confirmar o e-mail ou alterar `emailVerifiedAt`.
- Não haverá endpoint de emissão, reenvio ou confirmação de token nesta entrega.
- A conta não poderá ser considerada verificada por ação exclusiva do front-end. O estado real permanece `emailVerifiedAt = null` até uma futura verificação real aprovada.
- A ausência de verificação não poderá bloquear login, criação/ativação de perfil, busca, propostas, solicitações, contratações ou qualquer outra funcionalidade disponível ao papel da conta.
- A ativação futura da verificação real dependerá de decisão explícita e de implementação própria.

### 5.7. Encerramento de conta e dados pessoais

- Clientes e prestadores poderão solicitar o encerramento de suas contas.
- A solicitação deverá iniciar um processo de desativação da conta, impedindo novos acessos e operações conforme as regras de segurança.
- A existência de contratações em andamento, pagamentos pendentes, reembolsos, ocorrências ou outras obrigações deverá ser considerada antes da conclusão do encerramento.
- Registros financeiros, contratuais e de auditoria que precisem ser mantidos por obrigação legal, regulatória ou para exercício regular de direitos deverão ser preservados pelo período aplicável, com acesso restrito.
- Dados pessoais que não precisem mais ser mantidos deverão ser excluídos ou anonimizados quando permitido e tecnicamente adequado.
- O processo deverá informar ao usuário quando a conta estiver desativada e se existem dados ou registros que precisam ser mantidos, sem expor informações desnecessárias.
- Prazos de retenção, critérios de anonimização e tratamento de solicitações de exclusão deverão ser definidos conforme a legislação de proteção de dados aplicável, especialmente a LGPD, e validados juridicamente.

### 5.8. Ativação e desativação do perfil do prestador

- O prestador poderá desativar temporariamente seu perfil público sem encerrar sua conta.
- Enquanto estiver desativado, o perfil não deverá aparecer nas buscas e o prestador não poderá enviar novas propostas.
- A desativação não deverá cancelar nem apagar propostas já enviadas ou contratações existentes; esses registros e suas obrigações deverão ser preservados.
- O prestador poderá reativar o perfil quando desejar, desde que a conta esteja ativa e em situação regular.
- A ativação e desativação deverão ser validadas no back-end e registradas no histórico de auditoria.

### 5.9. Segurança e gerenciamento de sessão

- O acesso autenticado deverá utilizar sessões com prazo de validade.
- Ao realizar logout, somente a sessão correspondente deverá ser invalidada, impedindo sua reutilização.
- Após alteração autenticada de senha, redefinição de senha pelo fluxo de recuperação ou alteração de e-mail confirmada, todas as sessões existentes deverão ser invalidadas, inclusive a sessão atual; será necessário realizar novo login.
- A conta deverá possuir estado administrativo `ACTIVE`, `ADMIN_BLOCKED` ou `DEACTIVATED`. Contas novas iniciam em `ACTIVE`; somente contas `ACTIVE` podem autenticar. O bloqueio administrativo e a desativação invalidam todas as sessões e impedem novas autenticações. O desbloqueio de `ADMIN_BLOCKED` retorna a conta para `ACTIVE`, sem restaurar sessões antigas; `DEACTIVATED` é terminal nesta entrega.
- A desativação ou o encerramento da conta deverá invalidar todas as sessões e impedir novos acessos conforme o processo de encerramento e o tratamento de obrigações pendentes.
- O usuário deverá poder encerrar todas as outras sessões da conta, preservando a sessão utilizada para solicitar a operação. Não será necessário painel completo de dispositivos no MVP.
- A penalidade automática progressiva decorrente de tentativas inválidas não deverá invalidar sessões existentes nem impedir antecipadamente a verificação de credenciais corretas. Durante a penalidade, credenciais válidas poderão autenticar, desde que não exista bloqueio administrativo ou outra restrição independente. Bloqueio administrativo por suspeita de comprometimento continuará impedindo autenticação e invalidando todas as sessões.
- A desativação do perfil público de prestador não deverá invalidar a sessão da conta; deverá aplicar somente as restrições funcionais previstas para o perfil inativo.
- A estratégia de renovação deverá gerar identificador de sessão novo após autenticação bem-sucedida, sem reutilizar identificadores anteriores.
- A estratégia de renovação de sessão deverá utilizar mecanismos seguros compatíveis com a arquitetura de autenticação escolhida.
- Rotas e operações protegidas deverão validar a autenticação e as permissões no back-end; a proteção apenas na interface não será suficiente.
- O sistema deverá limitar tentativas de autenticação para reduzir tentativas automatizadas de acesso indevido.
- Ao atingir os limites definidos, deverá aplicar penalidade temporária progressiva por falhas inválidas, sem bloqueio permanente automático por conta ou IP.
- A progressão será controlada separadamente por chave de conta e IP, avaliadas em conjunto: janela móvel de 15 minutos; 5 falhas = 1 minuto, 7 = 5 minutos, 10 = 15 minutos, 12 = 30 minutos, 15 = 60 minutos e, nos ciclos seguintes, 15 falhas = 120 minutos.
- A contagem do ciclo é reiniciada após cada penalidade; a progressão da chave retorna ao primeiro nível somente após 24 horas sem novas falhas. Autenticação bem-sucedida não reinicia a progressão.
- Durante penalidade automática, credenciais corretas poderão autenticar; falhas adicionais não prolongam a penalidade ativa. Novas tentativas inválidas durante a penalidade continuam sujeitas ao atraso progressivo do ADR-0016, sem estender a penalidade nem revelar o estado da chave. Controles independentes de admissão/concorrência e bloqueio administrativo permanecem aplicáveis.
- O backend deverá usar contagem atômica, mensagens genéricas, identificadores derivados protegidos e confiança explícita em proxies para determinar o IP, conforme ADR-0012, ADR-0013, ADR-0016, ADR-0017 e ADR-0018.
- A duração da sessão permanece de 30 minutos de inatividade, com limite absoluto de 24 horas desde a criação. Detalhes de renovação, armazenamento, revogação e limpeza serão definidos na especificação técnica.

### 5.10. Regras de negócio

- No cadastro, o usuário deve escolher se deseja criar uma conta de cliente ou de prestador.
- A autenticação e o uso normal da plataforma não dependem de `emailVerifiedAt`; contas não verificadas seguem as mesmas permissões e regras de autorização definidas para seu papel e estado administrativo.
- Cada conta terá apenas um papel: `CLIENT` ou `PROVIDER`.
- O papel será definido no cadastro e não poderá ser alternado livremente pelo usuário após a criação da conta.
- Uma conta `CLIENT` não poderá executar operações exclusivas de prestador, e uma conta `PROVIDER` não poderá executar operações exclusivas de cliente.
- As permissões devem ser validadas no back-end em todas as operações protegidas; ocultar ações na interface não é controle de autorização suficiente.
- Os mecanismos técnicos de autenticação e recuperação de acesso serão definidos na especificação técnica. A conta não poderá alterar livremente seu papel após o cadastro; qualquer exceção deverá depender de processo administrativo autorizado e auditado, se vier a ser disponibilizado.

## 6. Cancelamentos e ocorrências

### 6.0. Classificação de escopo

Todos os fluxos descritos nesta seção fazem parte do **MVP**. São necessários para tratar exceções reais do ciclo de contratação, registrar responsabilidades e acompanhar consequências financeiras sem automatizar decisões que exigem análise humana.

| Funcionalidade | Escopo | Observação |
|---|---|---|
| Cancelamento por cliente ou prestador | MVP | Conforme motivo, etapa da contratação e regras acordadas. |
| Cancelamento consensual | MVP | Exige confirmação explícita de ambas as partes e registro dos termos. |
| Políticas de reembolso | MVP | Inclui solicitação, acompanhamento e confirmação pelo gateway; não presumir estorno concluído. |
| Abertura e acompanhamento de ocorrências | MVP | Vinculadas à contratação e disponíveis às partes autorizadas. |
| Prazo de resposta e apresentação de evidências | MVP | Inclui prazo padrão de 48 horas para resposta da outra parte. |
| Mensagens, esclarecimentos e anexos | MVP | Histórico preservado, arquivos validados e acesso restrito. |
| Análise e decisão administrativa humana | MVP | Sem decisões automáticas de culpa. |
| Resultados, justificativas e consequências | MVP | Decisões fundamentadas e auditáveis. |
| Contestação e revisão | MVP | Uma revisão por ocorrência, solicitada em até 48 horas. |
| Prazos para abertura e encerramento | MVP | Inclui janela de sete dias após conclusão e fluxo de revisão. |
| Prevenção de duplicidade e integridade dos registros | MVP | Ocorrências distintas permitidas; registros originais preservados. |
| Notificações internas relacionadas às ocorrências | MVP | Sem envio externo de e-mail, SMS ou push. |
| Critérios e políticas financeiras | MVP | Aplicar as regras aprovadas, respeitando a legislação e os recursos efetivos do gateway. |

**Observação jurídica e operacional:** as regras financeiras e de retenção de valores deverão passar por validação jurídica antes da disponibilização do produto. A implementação não poderá prometer ou registrar reembolso como concluído sem confirmação do gateway.

### 6.1. Princípios

- A política de cancelamento deve proteger tanto o cliente quanto o prestador.
- A aplicação de taxas ou consequências financeiras não deve depender apenas de quem iniciou o cancelamento; deve considerar o motivo, as responsabilidades e o estágio da contratação.
- Não deve haver cobrança de taxa de cancelamento ao cliente quando o cancelamento decorrer de descumprimento atribuível ao prestador, como não cumprir o prazo acordado, abandonar o serviço ou executar algo substancialmente diferente do combinado, após análise da ocorrência.
- O prestador também deve poder registrar uma ocorrência quando o cliente descumprir suas obrigações.
- As condições de cancelamento devem ser apresentadas às partes antes da confirmação da contratação.

### 6.2. Fluxo de ocorrência

1. Cliente ou prestador registra uma ocorrência vinculada à contratação e informa o motivo.
2. A outra parte é notificada e pode apresentar sua resposta.
3. O sistema mantém o histórico da ocorrência e permite anexar informações ou evidências pertinentes.
4. Um administrador da plataforma analisa as informações e evidências apresentadas pelas partes, aplicando a política de cancelamento.
5. O administrador registra a decisão e sua justificativa, incluindo o resultado para a contratação e os pagamentos.
6. A decisão administrativa não será automatizada no MVP; o sistema deverá oferecer meios para registrar a análise e seu resultado.

### 6.3. Prazo para abertura de ocorrências

- Cliente ou prestador poderá abrir uma ocorrência durante a contratação, enquanto houver obrigações ou etapas do serviço em andamento.
- Após a conclusão do serviço, a ocorrência poderá ser aberta em até 7 dias corridos, contados da data/hora em que a conclusão for registrada na plataforma.
- Encerrado esse prazo, a plataforma não permitirá a abertura de uma nova ocorrência relacionada àquela conclusão, sem prejuízo dos direitos legais das partes.
- A data/hora da conclusão e da abertura deverão ser registradas para permitir a validação do prazo.
- Situações excepcionais e eventuais prazos legais prevalecem sobre a regra operacional da plataforma e deverão ser tratados por canal administrativo adequado.

### 6.4. Quantidade e duplicidade de ocorrências

- Uma contratação poderá ter mais de uma ocorrência, desde que cada registro trate de um fato ou problema distinto.
- A abertura de uma nova ocorrência deverá identificar claramente o fato relatado, evitando reunir problemas sem relação entre si em um único registro.
- Ocorrências que relatem o mesmo fato ou problema poderão ser recusadas como duplicadas ou vinculadas à ocorrência já existente, mediante justificativa administrativa.
- A identificação de duplicidade deverá considerar o contexto, as partes envolvidas, o fato relatado e as evidências, não apenas a semelhança textual das descrições.
- A decisão de recusar ou vincular uma ocorrência por duplicidade deverá ser registrada no histórico, com responsável, data/hora e justificativa.
- A existência de uma ocorrência anterior não deverá impedir o registro de um fato novo e distinto relacionado à mesma contratação.

### 6.5. Critérios para possíveis descumprimentos do cliente

As situações abaixo poderão caracterizar descumprimento do cliente e deverão ser avaliadas pelo administrador considerando as condições acordadas, as justificativas e as evidências apresentadas:

- **Falta de pagamento:** não realizar um pagamento devido conforme as condições e os prazos da contratação, sem justificativa aceita após análise.
- **Falta de informações ou materiais necessários:** deixar de fornecer informações, materiais ou orientações que sejam de sua responsabilidade e indispensáveis à execução do serviço.
- **Impedimento injustificado de acesso:** impedir o acesso ao local do serviço previamente combinado, quando esse acesso for necessário à execução.
- **Solicitação fora do escopo:** exigir atividades relevantes que não estejam contempladas na proposta aceita, sem negociação ou acordo entre as partes.
- **Conduta abusiva ou desrespeitosa:** adotar comportamento que viole condições acordadas ou inviabilize a execução adequada do serviço.

- Esses critérios representam hipóteses para análise, não decisões automáticas de responsabilidade.
- A ocorrência deverá descrever o problema e, sempre que possível, incluir evidências pertinentes.
- O administrador deverá considerar o contexto da contratação, as manifestações de ambas as partes e as evidências disponíveis antes de registrar uma decisão fundamentada.

### 6.6. Critérios para possíveis descumprimentos do prestador

As situações abaixo poderão caracterizar descumprimento do prestador e deverão ser avaliadas pelo administrador considerando as condições acordadas, as justificativas e as evidências apresentadas:

- **Abandono do serviço:** deixar de executar o serviço contratado sem justificativa ou comunicação adequada.
- **Atraso injustificado:** não cumprir o prazo acordado sem apresentar justificativa aceita após análise.
- **Execução incompleta:** deixar de realizar parte relevante do serviço contratado.
- **Entrega divergente:** executar algo substancialmente diferente do que foi descrito na proposta aceita.
- **Problemas relevantes de qualidade:** entregar um serviço com falhas que comprometam o resultado acordado.
- **Descumprimento de condições acordadas:** deixar de respeitar condições expressamente registradas e aceitas pelas partes.

- Esses critérios representam hipóteses para análise, não decisões automáticas de responsabilidade.
- A ocorrência deverá descrever o problema e, sempre que possível, incluir evidências pertinentes.
- O administrador deverá considerar o contexto da contratação, as manifestações de ambas as partes e as evidências disponíveis antes de registrar uma decisão fundamentada.

### 6.7. Regras da análise administrativa

- A ocorrência deverá ficar vinculada à contratação e identificar quem a abriu, o motivo, a descrição e as datas relevantes.
- A outra parte deverá ter 48 horas, contadas a partir da notificação, para apresentar sua resposta.
- Se não houver resposta dentro das 48 horas, o administrador poderá analisar a ocorrência com as informações disponíveis.
- A ausência de resposta não representa, por si só, reconhecimento de culpa ou confirmação das alegações; a decisão deverá considerar as evidências e o histórico disponíveis.
- Ambas as partes poderão anexar imagens e documentos pertinentes à ocorrência como evidências, respeitando os formatos e limites de tamanho definidos na especificação técnica.
- O administrador deverá consultar o histórico da contratação, os pagamentos e as informações apresentadas por ambas as partes.
- A decisão deverá registrar o responsável pela análise, a conclusão, a justificativa e as ações determinadas.
- O sistema deverá manter um histórico auditável das alterações e decisões da ocorrência.
- A análise deverá seguir os critérios de possível descumprimento definidos nas subseções 6.5 e 6.6 e as permissões administrativas estabelecidas na seção 7.

### 6.8. Resultados da análise de ocorrências

A análise administrativa de uma ocorrência deverá permitir os seguintes resultados:

| Resultado | Significado |
|---|---|
| `PROCEDENT` | A análise confirmou o descumprimento alegado, com base nas informações e evidências disponíveis. |
| `PARTIALLY_PROCEDENT` | A análise confirmou apenas parte das alegações apresentadas. |
| `UNFOUNDED` | A análise não identificou elementos suficientes para confirmar o descumprimento alegado. |
| `INCONCLUSIVE` | As informações e evidências disponíveis não permitem chegar a uma conclusão segura. |

- Toda decisão deverá registrar o resultado, a justificativa, o administrador responsável e a data/hora.
- Nos resultados procedente e parcialmente procedente, a justificativa deverá identificar quais alegações foram confirmadas.
- O resultado inconclusivo não deverá ser tratado automaticamente como culpa de qualquer das partes.
- A decisão deverá indicar as consequências aplicáveis à contratação e aos pagamentos, quando houver, respeitando a política de cancelamento, os recursos do gateway e as regras legais aplicáveis.
- A decisão e seus efeitos deverão permanecer disponíveis no histórico auditável da ocorrência e da contratação.

### 6.9. Contestação e revisão da decisão

- A parte afetada por uma decisão administrativa poderá solicitar uma revisão uma única vez por ocorrência.
- O prazo para solicitar a revisão será de 48 horas após a comunicação da decisão administrativa à parte afetada.
- Encerrado esse prazo sem solicitação, a decisão será considerada definitiva no âmbito da plataforma, sem prejuízo dos direitos legais das partes.
- A solicitação deverá apresentar a justificativa e, quando possível, novas informações ou evidências que não tenham sido consideradas na análise inicial.
- A revisão deverá ser realizada por um administrador diferente daquele que tomou a decisão inicial, sempre que houver disponibilidade operacional.
- A revisão deverá registrar o administrador responsável, a data/hora, os argumentos e evidências considerados e a decisão final fundamentada.
- A solicitação de revisão não deverá alterar automaticamente o estado da contratação nem o estado dos pagamentos.
- A decisão da revisão deverá permanecer vinculada ao histórico da ocorrência e da contratação.

### 6.10. Encerramento da ocorrência

- A ocorrência somente poderá ser considerada encerrada após a conclusão da análise administrativa e o cumprimento do fluxo de contestação e revisão.
- Quando nenhuma contestação for solicitada, a ocorrência poderá ser encerrada após o término do prazo de 48 horas contado da comunicação da decisão administrativa à parte afetada.
- Se uma contestação for solicitada dentro do prazo, a ocorrência permanecerá aberta durante a revisão e somente poderá ser encerrada após o registro da decisão final da revisão.
- Enquanto houver uma revisão pendente, a ocorrência não deverá ser marcada como encerrada.
- O encerramento deverá registrar a data/hora e manter acessíveis o resultado da análise inicial, eventual revisão, justificativas e responsáveis.
- O encerramento da ocorrência não deverá, por si só, alterar automaticamente os estados da contratação ou dos pagamentos; eventuais efeitos deverão decorrer das decisões registradas e das regras financeiras aplicáveis.

### 6.11. Mensagens e esclarecimentos durante a ocorrência

- Cliente e prestador poderão trocar mensagens relacionadas à ocorrência durante seu andamento, respeitando as permissões de acesso e os prazos aplicáveis.
- As mensagens deverão permanecer vinculadas à ocorrência e integrar seu histórico auditável, com identificação do autor e data/hora.
- As partes poderão utilizar as mensagens para apresentar explicações e complementar as informações já registradas, sem substituir o registro formal das evidências.
- O administrador poderá solicitar esclarecimentos adicionais a uma ou ambas as partes, registrando a solicitação e o prazo concedido para resposta.
- A solicitação de esclarecimentos e as respectivas respostas deverão ficar registradas no histórico da ocorrência.
- Os prazos específicos para resposta a solicitações adicionais do administrador serão definidos posteriormente na especificação do fluxo.
- Após o encerramento definitivo da ocorrência, não será possível adicionar novas mensagens, salvo reabertura administrativa devidamente justificada e registrada.
- As mensagens não poderão alterar diretamente decisões administrativas nem estados de contratação ou pagamento.

### 6.12. Anexos nas mensagens da ocorrência

- Cliente e prestador poderão anexar imagens e documentos às mensagens da ocorrência para complementar explicações e informações apresentadas.
- Os anexos deverão permanecer vinculados à mensagem e à ocorrência correspondente, com registro de autor e data/hora.
- Os formatos permitidos, o tamanho máximo por arquivo e a quantidade máxima de anexos deverão seguir a política definida para evidências da ocorrência e ser detalhados na especificação técnica.
- O back-end deverá validar os arquivos recebidos, incluindo tipo e tamanho, e impedir formatos não permitidos.
- Os arquivos deverão ser armazenados e disponibilizados de forma segura, com acesso restrito às partes autorizadas e aos administradores responsáveis pela análise.
- Anexos não poderão ser substituídos ou removidos de forma a comprometer o histórico da ocorrência; eventuais correções deverão preservar o registro original e sua rastreabilidade.
- Após o encerramento definitivo da ocorrência, não será possível adicionar novos anexos, salvo reabertura administrativa devidamente justificada e registrada.

### 6.13. Notificações relacionadas às ocorrências

- A plataforma deverá gerar notificações internas para os usuários envolvidos quando uma ocorrência for aberta.
- Deverão ser geradas notificações quando uma nova mensagem ou anexo for enviado, quando o administrador solicitar esclarecimentos, quando uma resposta for registrada e quando uma decisão ou revisão for publicada.
- A plataforma deverá notificar os responsáveis quando houver prazos de resposta ou contestação próximos do vencimento, conforme regras de antecedência a serem definidas na especificação técnica.
- As notificações deverão direcionar o usuário ao contexto da ocorrência, respeitando as permissões de acesso.
- As notificações seguirão as regras gerais de notificações internas do produto, incluindo identificação de leitura, histórico e retenção.
- No MVP, as notificações serão exclusivamente internas, sem envio real por e-mail, SMS ou push.

### 6.14. Integridade e moderação de mensagens e anexos

- Cliente e prestador não poderão excluir mensagens ou anexos já enviados para uma ocorrência.
- Caso uma informação tenha sido enviada incorretamente, o autor poderá enviar uma mensagem complementar esclarecendo ou corrigindo o conteúdo, sem substituir o registro original.
- Administradores autorizados poderão restringir a visualização de conteúdo inadequado ou que viole as regras da plataforma, quando necessário.
- Qualquer restrição administrativa deverá preservar o registro original para fins de auditoria, registrar responsável, data/hora e justificativa, e impedir acesso por usuários não autorizados.
- A moderação não deverá apagar ou alterar silenciosamente mensagens, anexos ou seus metadados.
- As regras de acesso aos registros preservados deverão observar as obrigações legais e a política de retenção aplicável.

### 6.15. Regras financeiras e execução de reembolsos

- Não haverá cobrança de taxa adicional de cancelamento quando a ocorrência for julgada procedente contra a parte responsável pelo descumprimento.
- Quando uma ocorrência for analisada e considerada procedente contra o prestador, o cliente terá direito ao reembolso integral dos valores que já tiver pago pela contratação, sem taxa de cancelamento.
- O reembolso deverá ser solicitado ao gateway por meio de uma operação de estorno ou mecanismo equivalente suportado pela integração; a plataforma deverá acompanhar e registrar o resultado.
- A obrigação de reembolsar integralmente representa a regra de negócio da plataforma, mas sua execução técnica dependerá dos recursos, prazos e condições do gateway escolhido. A plataforma não mantém custódia dos valores.
- Se o gateway não oferecer suporte ao estorno necessário, essa limitação deverá ser comunicada e tratada operacionalmente; não se deve marcar o reembolso como concluído sem confirmação.
- Os critérios de possível descumprimento, prazos de manifestação, processo de análise e consequências para cada parte estão definidos nas subseções 6.2 a 6.10. A avaliação dos fatos e das evidências permanece humana, sem decisão automática.
- Quando o cliente solicitar o cancelamento por desistência própria, sem descumprimento atribuível ao prestador, poderá fazê-lo, mas não terá direito ao reembolso do pagamento inicial de 50%, independentemente de o serviço já ter sido iniciado.
- Quando o prestador solicitar o cancelamento por desistência própria, sem descumprimento atribuível ao cliente, o cliente terá direito ao reembolso integral dos valores pagos pela contratação.
- O reembolso deverá ser solicitado ao gateway e acompanhado até sua confirmação; a contratação não deve ser tratada como reembolsada antes da confirmação da operação.
- Se o cancelamento decorrer de descumprimento comprovado do cliente, o caso deverá ser tratado pelo fluxo de ocorrência, não sendo aplicado automaticamente o reembolso integral previsto para desistência imotivada do prestador.
- Cliente e prestador poderão solicitar o encerramento consensual da contratação, desde que ambos confirmem explicitamente o acordo.
- O acordo deverá registrar o valor a reembolsar ao cliente, que poderá ser integral, parcial ou inexistente, conforme o que as partes aceitarem e os limites legais e operacionais aplicáveis.
- O reembolso acordado deverá ser solicitado ao gateway e acompanhado até sua confirmação; o sistema não poderá registrar como concluído um estorno ainda não confirmado.
- O cancelamento consensual e seus termos deverão ficar registrados no histórico da contratação.
- Essa regra de não reembolso não se aplica quando a ocorrência for julgada procedente contra o prestador; nesse caso prevalece o direito ao reembolso integral dos valores pagos.
- A política de retenção do pagamento inicial deverá ser apresentada ao cliente antes da contratação e submetida à validação jurídica quanto à sua compatibilidade com a legislação aplicável, especialmente as normas de proteção ao consumidor.
- Os procedimentos operacionais para executar e acompanhar reembolsos, bem como os critérios de análise de ocorrências, serão detalhados na especificação técnica e após a escolha do gateway.

## 7. Painel administrativo

### 7.0. Classificação de escopo

Todos os recursos administrativos desta seção fazem parte do **MVP**. A operação da plataforma exige gestão de ocorrências, governança de acessos, tratamento de contas e rastreabilidade das decisões.

| Funcionalidade | Escopo | Observação |
|---|---|---|
| Painel de gestão de ocorrências | MVP | Consulta, filtros, histórico, mensagens, anexos, prazos e decisões. |
| Atribuição e reatribuição de ocorrências | MVP | Responsável principal definido e alterações registradas. |
| Papéis e permissões ADMIN/SUPER_ADMIN | MVP | Menor privilégio; criação de admins somente por SUPER_ADMIN. |
| Auditoria de ações administrativas | MVP | Registrar responsável, ação, data/hora, recurso e justificativa/contexto. |
| Impedimento e conflito de interesse | MVP | Redistribuição para administrador sem conflito; contingência segura se necessário. |
| Prazos de análise e prorrogação | MVP | Início em até 48h; conclusão em até cinco dias, com uma prorrogação justificada de até cinco dias. |
| Escalonamento de atrasos e indisponibilidade | MVP | Notificar SUPER_ADMIN e bloquear operações administrativas críticas quando não houver governança segura. |
| Consulta e pesquisa de usuários | MVP | CLIENT e PROVIDER, com acesso conforme permissões. |
| Bloqueio e reativação de contas | MVP | Motivo, responsável, invalidação de sessões e auditoria; sem exclusão de histórico. |
| Solicitação e revisão de bloqueios | MVP | Pedido do usuário não suspende o bloqueio; revisão fundamentada e auditável. |
| Moderação de conteúdo | MVP | Restringir conteúdo inadequado sem apagar o registro original. |


O administrador terá um painel próprio, separado das interfaces de cliente e prestador, com acesso restrito a contas administrativas autorizadas.

### 7.1. Gestão de ocorrências

- Consultar ocorrências e seus estados, com filtros por período, estado e partes envolvidas.
- Acessar o histórico da ocorrência, mensagens, anexos e evidências, respeitando as permissões administrativas.
- Solicitar esclarecimentos às partes e acompanhar os respectivos prazos e respostas.
- Registrar decisões administrativas fundamentadas, incluindo resultado, justificativa e consequências aplicáveis.
- Consultar e conduzir solicitações de revisão, preferencialmente atribuindo a revisão a administrador diferente daquele que proferiu a decisão original.

### 7.2. Moderação de conteúdo

- Restringir a visualização de mensagens ou anexos inadequados, quando necessário e mediante justificativa.
- Preservar o conteúdo original e os metadados para auditoria, sem exclusão ou alteração silenciosa.
- Registrar o administrador responsável, data/hora, justificativa e conteúdo afetado por cada ação de moderação.

### 7.3. Atribuição e responsabilidade por ocorrências

- Cada ocorrência em análise deverá possuir um administrador responsável principal, encarregado de conduzir as atividades administrativas e acompanhar os prazos.
- O SUPER_ADMIN poderá atribuir ou reatribuir ocorrências a administradores ativos.
- A substituição do responsável também poderá ocorrer quando necessária por indisponibilidade, impedimento ou conflito de interesse, respeitando as permissões administrativas.
- Toda atribuição ou reatribuição deverá registrar o responsável anterior, o novo responsável, quem realizou a alteração, data/hora e justificativa.
- O administrador responsável poderá conduzir a análise, solicitar esclarecimentos e preparar o registro da decisão dentro de suas permissões.
- A revisão de uma decisão deverá ser atribuída preferencialmente a administrador diferente daquele que proferiu a decisão original.
- A atribuição de uma ocorrência não limitará o acesso de outros administradores autorizados quando a atuação for necessária, e todas as ações deverão permanecer auditadas.
- A desativação de uma conta administrativa não poderá deixar ocorrências sem responsável; o SUPER_ADMIN deverá poder reatribuí-las.

### 7.4. Níveis e permissões administrativas

- A plataforma terá dois níveis administrativos: ADMIN e SUPER_ADMIN.
- O ADMIN poderá consultar e analisar ocorrências, solicitar esclarecimentos, registrar decisões e revisões conforme sua atribuição, e moderar mensagens e anexos.
- O SUPER_ADMIN terá as permissões do ADMIN e poderá criar, consultar, atualizar, ativar e desativar contas administrativas.
- O SUPER_ADMIN não poderá remover ou alterar registros de auditoria por meio das operações comuns de gestão de contas.
- A criação do primeiro SUPER_ADMIN deverá ocorrer por mecanismo seguro de provisionamento no ambiente de implantação, sem cadastro público.
- A criação de novos administradores deverá ser restrita ao SUPER_ADMIN e registrada em auditoria.
- As permissões deverão ser verificadas no back-end em todas as operações administrativas.
- O sistema deverá impedir que uma conta administrativa conceda a si própria permissões superiores às que já possui.
- Os procedimentos para recuperação de acesso e eventual substituição do SUPER_ADMIN deverão ser definidos na especificação técnica, com controles que evitem perda de governança.

### 7.5. Auditoria das ações administrativas

- Consultar o histórico de ações administrativas, incluindo análises, decisões, revisões e moderação.
- Cada ação deverá identificar o administrador responsável, a ação realizada, o recurso afetado, data/hora e justificativa ou contexto aplicável.
- O painel não permitirá alterar ou excluir registros de auditoria por meio das operações administrativas comuns.
- As permissões administrativas deverão ser verificadas no back-end em todas as operações.


- A plataforma deverá disponibilizar uma área administrativa protegida por permissões específicas, separadas dos papéis de cliente e prestador.
- O administrador autorizado poderá consultar usuários, solicitações e contratações para fins de suporte e análise.
- O administrador poderá consultar ocorrências abertas, visualizar as informações e evidências apresentadas pelas partes e registrar decisões com justificativas.
- O administrador poderá acompanhar solicitações de reembolso e seus respectivos estados, sem marcar um reembolso como concluído antes da confirmação do gateway.
- As ações administrativas relevantes, especialmente decisões sobre ocorrências, alterações de estado e acompanhamento de reembolsos, deverão ser registradas em histórico de auditoria com identificação do responsável e data/hora.
- O acesso às funções administrativas deverá ser validado no back-end; não será suficiente ocultar opções na interface.
- Clientes e prestadores poderão realizar cadastro público, escolhendo exclusivamente um dos papéis `CLIENT` ou `PROVIDER`.
- Não haverá cadastro público de contas administrativas.
- A primeira conta administrativa deverá ser provisionada de forma segura por configuração do ambiente ou procedimento controlado de implantação, sem credenciais padrão expostas no código ou na documentação pública.
- Somente um administrador autorizado poderá criar outras contas administrativas.
- A criação, desativação e gestão de contas administrativas deverão ser protegidas por autorização no back-end e registradas no histórico de auditoria.
- A implementação deverá aplicar no back-end os níveis e permissões ADMIN e SUPER_ADMIN definidos nesta seção.

### 7.6. Impedimento e conflito de interesse

- Um administrador deverá declarar impedimento e não poderá conduzir a análise nem registrar a decisão de uma ocorrência quando tiver participado diretamente da contratação envolvida ou possuir vínculo pessoal que possa comprometer sua imparcialidade em relação a qualquer uma das partes.
- Ao identificar possível conflito de interesse, o administrador deverá comunicar o impedimento e solicitar a redistribuição da ocorrência ao SUPER_ADMIN.
- O SUPER_ADMIN deverá avaliar a solicitação e, quando aplicável, atribuir a ocorrência a outro administrador ativo e sem impedimento conhecido.
- O administrador impedido não poderá decidir sobre a própria solicitação de impedimento nem sobre a ocorrência relacionada.
- A declaração de impedimento, sua avaliação, a decisão administrativa e eventual reatribuição deverão ser registradas em auditoria, com responsáveis, data/hora e justificativa.
- Se o SUPER_ADMIN estiver impedido e não houver outro SUPER_ADMIN ativo e apto, operações administrativas críticas que dependam desse nível de autorização permanecerão bloqueadas até o restabelecimento seguro da governança, conforme a subseção 7.11.

### 7.7. Prazo para início da análise administrativa

- Após a atribuição de uma ocorrência, o administrador responsável deverá iniciar sua análise em até 48 horas.
- Considera-se início da análise o registro de uma primeira ação administrativa pertinente, como revisar as informações e evidências, solicitar esclarecimentos ou registrar uma manifestação de andamento.
- Se não for possível iniciar ou concluir a análise no prazo esperado, o administrador deverá registrar uma justificativa.
- Quando houver necessidade de prorrogação que afete a previsão de conclusão, as partes envolvidas deverão ser informadas por notificação interna, sem exposição de informações administrativas restritas.
- A prorrogação não poderá eliminar os direitos de manifestação ou contestação das partes, nem alterar automaticamente os estados da contratação ou dos pagamentos.
- O prazo, a justificativa, as comunicações e as ações realizadas deverão permanecer registrados para auditoria.
- O escalonamento por descumprimento dos prazos deverá seguir a subseção 7.10.

### 7.8. Prazo para conclusão da análise administrativa

- O administrador responsável deverá concluir a análise da ocorrência em até 5 dias corridos, contados a partir do início efetivo da análise.
- A conclusão deverá incluir o resultado, a justificativa, as alegações consideradas, as evidências avaliadas e as consequências contratuais ou financeiras aplicáveis, quando houver.
- Quando forem necessários esclarecimentos ou evidências adicionais que impeçam a conclusão no prazo, o administrador poderá solicitar prorrogação mediante justificativa registrada.
- A prorrogação e a nova previsão de conclusão deverão ser comunicadas às partes por notificação interna, preservando informações administrativas restritas.
- A prorrogação não poderá eliminar os direitos de manifestação ou contestação das partes, nem alterar automaticamente os estados da contratação ou dos pagamentos.
- O prazo original, as solicitações de prorrogação, as justificativas, as comunicações e a conclusão deverão permanecer registrados para auditoria.
- A prorrogação única e o escalonamento por atraso deverão seguir as subseções 7.9 e 7.10.

### 7.9. Limite de prorrogação da análise administrativa

- O prazo de conclusão da análise poderá ser prorrogado uma única vez, por até 5 dias corridos.
- A prorrogação deverá ser solicitada pelo administrador responsável antes do encerramento do prazo original, acompanhada de justificativa concreta relacionada à necessidade de esclarecimentos ou obtenção/avaliação de evidências.
- A solicitação deverá informar a nova previsão de conclusão e ser comunicada às partes por notificação interna.
- Não será permitida uma segunda prorrogação pelo fluxo administrativo comum.
- Se circunstâncias excepcionais impedirem a conclusão mesmo após a prorrogação, o caso deverá ser escalonado ao SUPER_ADMIN para definição de providências, com justificativa e registro auditável; esse procedimento não deverá permitir prorrogações automáticas ou indefinidas.

### 7.10. Descumprimento dos prazos administrativos

- Se o administrador responsável não iniciar a análise em até 48 horas após a atribuição, o sistema deverá notificar o SUPER_ADMIN.
- Se o administrador não concluir a análise dentro do prazo de 5 dias corridos, considerada eventual prorrogação única aprovada conforme as regras deste documento, o sistema também deverá notificar o SUPER_ADMIN.
- O SUPER_ADMIN deverá verificar o motivo do atraso e registrar a providência adotada, podendo manter o responsável atual ou reatribuir a ocorrência a outro administrador ativo e sem impedimento.
- A verificação, a justificativa e eventual reatribuição deverão ser registradas em auditoria.
- O descumprimento de prazo administrativo não poderá gerar decisão automática contra cliente ou prestador, nem alterar automaticamente os estados da ocorrência, contratação ou pagamentos.
- As regras de escalonamento, alertas e acompanhamento de atrasos serão detalhadas na especificação técnica.

### 7.11. Indisponibilidade e contingência do SUPER_ADMIN

- Quando houver mais de um SUPER_ADMIN ativo e sem impedimento, outro SUPER_ADMIN poderá assumir as responsabilidades administrativas necessárias em caso de indisponibilidade, afastamento ou conflito de interesse do responsável original.
- A substituição deverá ser registrada em auditoria, com identificação dos envolvidos, motivo e data/hora.
- Se não houver outro SUPER_ADMIN ativo e apto, operações administrativas críticas que dependam desse nível de autorização deverão permanecer bloqueadas até que a governança seja restabelecida.
- A recuperação deverá ocorrer por procedimento seguro e controlado no ambiente de implantação, com verificação de autorização e registro auditável, sem credenciais padrão, acesso público ou mecanismo de elevação de privilégio disponível a usuários comuns.
- A indisponibilidade do SUPER_ADMIN não deverá interromper automaticamente as operações regulares de clientes e prestadores que não dependam de intervenção administrativa.
- Os procedimentos técnicos de recuperação, validação de identidade e continuidade operacional serão definidos na especificação técnica, respeitando a regra de governança estabelecida nesta subseção.

### 7.12. Consulta e gestão de usuários

- O painel administrativo deverá permitir consultar contas de clientes e prestadores e visualizar seus respectivos perfis e estados.
- A consulta deverá permitir pesquisa por nome, e-mail ou papel (`CLIENT` ou `PROVIDER`), respeitando as permissões administrativas.
- O acesso aos dados deverá observar o princípio do menor privilégio; informações pessoais e dados sensíveis não necessários à atividade administrativa não deverão ser exibidos.
- Ações administrativas sobre contas, como bloqueio, reativação ou outras restrições de acesso, deverão exigir permissão específica, justificativa e registro de auditoria com responsável e data/hora.
- A gestão administrativa não deverá permitir exclusão de registros financeiros, contratuais ou de auditoria.
- As diferenças entre bloqueio administrativo, desativação voluntária de perfil e encerramento de conta deverão ser respeitadas, sem tratar essas operações como equivalentes.
- Os níveis de autorização, motivos permitidos, efeitos sobre sessões e operações em andamento e procedimentos de contestação serão detalhados na especificação técnica.

### 7.13. Bloqueio administrativo de contas

- Os papéis `ADMIN` e `SUPER_ADMIN` poderão bloquear e desbloquear contas `CLIENT` e `PROVIDER`. Contas administrativas não poderão ser alvo desses endpoints nesta entrega. O bloqueio permanecerá ativo até desbloqueio explícito; não haverá expiração automática.
- Toda ação de bloqueio ou desbloqueio exigirá justificativa não vazia (máximo de 1000 caracteres), identificará o administrador responsável e registrará ação, conta afetada e data/hora em auditoria.
- O bloqueio deverá impedir a autenticação e novas operações da conta, além de invalidar suas sessões ativas.
- O bloqueio não deverá excluir nem alterar automaticamente solicitações, propostas, contratações, pagamentos, ocorrências ou registros de auditoria existentes.
- Obrigações e operações em andamento deverão permanecer registradas e poderão exigir tratamento administrativo específico, sem presumir cancelamento, culpa ou reembolso automático.
- O desbloqueio deverá depender de autorização administrativa e registrar responsável, data/hora e justificativa. Somente contas em `ADMIN_BLOCKED` podem ser desbloqueadas; `DEACTIVATED` não poderá ser reativada nesta entrega.
- O usuário deverá ser informado sobre o bloqueio e, quando apropriado, sobre os meios para solicitar revisão, sem revelar informações cuja divulgação possa comprometer uma investigação ou a segurança da plataforma.
- O bloqueio não altera nem exclui solicitações, propostas, contratações, pagamentos ou ocorrências existentes. A revisão/contestação de bloqueios permanece fora do escopo desta entrega.

### 7.14. Revisão de bloqueios administrativos

- O usuário cuja conta foi bloqueada poderá solicitar uma revisão administrativa, apresentando justificativa e informações relevantes.
- A solicitação de revisão não suspenderá nem removerá automaticamente o bloqueio.
- Sempre que possível, a revisão deverá ser conduzida por administrador diferente daquele que aplicou o bloqueio, sem impedimento ou conflito de interesse.
- O administrador responsável pela revisão deverá avaliar os argumentos e informações apresentados e registrar uma decisão fundamentada.
- A decisão poderá manter, modificar ou revogar o bloqueio, conforme os elementos analisados e as regras da plataforma.
- A solicitação, os responsáveis, a decisão, a justificativa e as respectivas datas/horários deverão permanecer registrados em auditoria.
- Prazos, limites de solicitações de revisão, critérios de decisão e forma de comunicação ao usuário serão definidos na especificação técnica e nos termos da plataforma.

## 8. Notificações internas

### 8.0. Classificação de escopo

Todos os recursos de notificações internas desta seção fazem parte do **MVP**. Eles mantêm clientes, prestadores e administradores informados sobre eventos e pendências relevantes dos fluxos da plataforma.

| Funcionalidade | Escopo | Observação |
|---|---|---|
| Geração de notificações por eventos do produto | MVP | Propostas, pagamentos, execução, ocorrências, decisões, revisões, reembolsos e prazos. |
| Central de notificações por usuário | MVP | Cada usuário acessa somente suas próprias notificações. |
| Exibição de título, mensagem e data/hora | MVP | Ordenação das mais recentes para as mais antigas. |
| Estado lida/não lida | MVP | Marcação individual e em massa. |
| Contador de notificações não lidas | MVP | Atualizado conforme leitura. |
| Navegação para o contexto relacionado | MVP | Verificar autorização antes de abrir o recurso de destino. |
| Retenção e exclusão automática | MVP | Retenção de 90 dias desde a criação, independentemente de leitura. |
| Isolamento e autorização | MVP | Consultas e operações sempre limitadas ao usuário autenticado. |
| E-mail, SMS e notificações push externas | Fora do MVP | Não implementar envio externo nesta versão. |

A exclusão automática de notificações não deverá remover solicitações, propostas, contratações, pagamentos, ocorrências ou registros de auditoria relacionados.


- A plataforma deverá disponibilizar notificações internas para comunicar eventos relevantes aos usuários.
- No MVP, as notificações serão exibidas dentro da própria plataforma; envio por e-mail, SMS ou push não faz parte do escopo inicial.
- Eventos que devem gerar notificações:
  - Nova proposta recebida pelo cliente.
  - Proposta aceita ou recusada.
  - Pagamento confirmado ou com falha.
  - Serviço marcado como concluído.
  - Pagamento final pendente após o prazo de 24 horas.
  - Nova ocorrência aberta; o administrador deverá ser notificado para iniciar a análise.
  - Resposta adicionada a uma ocorrência; o administrador deverá ser notificado quando houver resposta disponível para análise.
  - Término do prazo de 48 horas para resposta de uma ocorrência; o administrador deverá ser notificado de que o prazo terminou e poderá analisar o caso com as informações disponíveis.
  - Decisão administrativa registrada para uma ocorrência.
  - Solicitação de manifestação em ocorrência, informando o prazo de 48 horas.
  - Falha em uma solicitação de reembolso ou necessidade de acompanhamento; o administrador deverá ser notificado.
- Cada notificação deverá identificar o evento relacionado e permitir que o usuário acesse o contexto correspondente, respeitando suas permissões.
- As notificações deverão ser apresentadas em uma lista ordenada da mais recente para a mais antiga.
- Cada notificação deverá conter, no mínimo, título, mensagem, data e horário de criação e indicação de leitura.
- A interface deverá apresentar um indicador com a quantidade de notificações não lidas.
- O usuário poderá marcar uma notificação como lida.
- O usuário deverá poder marcar todas as suas notificações como lidas em uma única ação.
- A operação de marcar notificações como lidas deverá afetar somente notificações destinadas ao usuário autenticado e ser validada no back-end.
- Ao selecionar uma notificação, o sistema deverá direcionar o usuário ao contexto relacionado, desde que ele ainda tenha permissão para acessá-lo.
- Cada usuário poderá consultar somente as notificações destinadas a ele; a autorização deverá ser validada no back-end.
- As notificações deverão ser mantidas por 90 dias a partir da data e hora de criação, independentemente de estarem lidas ou não.
- Após o prazo de 90 dias, as notificações deverão ser excluídas automaticamente por um processo executado no back-end.
- A exclusão de notificações não deverá remover solicitações, propostas, contratações, pagamentos ou registros de auditoria relacionados, que seguirão suas próprias políticas de retenção.

## 9. Painel do cliente

### 9.0. Classificação de escopo

**Todos os requisitos desta seção fazem parte do MVP**, incluindo:

- Visão consolidada da jornada do cliente.
- Exibição das solicitações abertas.
- Destaque das propostas recebidas que aguardam decisão.
- Exibição das contratações aguardando pagamento.
- Exibição dos serviços em andamento e concluídos.
- Destaque dos pagamentos pendentes, discriminando sinal ou saldo.
- Exibição de notificações recentes e acesso à central de notificações.
- Isolamento dos dados para mostrar somente informações pertencentes ao cliente autenticado.
- Navegação para os detalhes de cada item, respeitando as permissões de acesso.

Os requisitos gerais de paginação e filtros são definidos na seção 11 e também serão classificados separadamente.


- O cliente deverá ter um painel inicial com uma visão consolidada de sua jornada na plataforma.
- O painel deverá apresentar suas solicitações abertas.
- O painel deverá destacar propostas recebidas que estejam pendentes de decisão.
- O painel deverá apresentar contratações aguardando pagamento.
- O painel deverá apresentar serviços em andamento e serviços concluídos.
- O painel deverá destacar pagamentos pendentes, incluindo o sinal ou o saldo quando aplicável.
- O painel deverá apresentar notificações recentes e permitir acessar a central de notificações.
- As informações exibidas deverão corresponder somente às solicitações, propostas, contratações e pagamentos do cliente autenticado.
- O painel deverá permitir navegar para os detalhes de cada item, respeitando as permissões de acesso.

## 10. Painel do prestador

### 10.0. Classificação de escopo

**Todos os requisitos desta seção fazem parte do MVP**, incluindo:

- Visão consolidada das oportunidades e dos serviços contratados pelo prestador.
- Exibição de solicitações abertas disponíveis para envio de propostas.
- Exibição das propostas enviadas e de seus respectivos estados.
- Destaque das contratações aguardando confirmação do pagamento inicial.
- Exibição dos serviços em andamento e daqueles que aguardam a ação do prestador para informar a conclusão.
- Exibição dos serviços concluídos e do estado financeiro das contratações relacionadas, incluindo pagamentos pendentes.
- Exibição de notificações recentes e acesso à central de notificações.
- Isolamento dos dados para mostrar somente propostas e contratações do prestador autenticado, além das solicitações abertas disponibilizadas publicamente para propostas.
- Navegação para os detalhes de cada item, respeitando as permissões de acesso.

Os requisitos gerais de paginação e filtros são definidos na seção 11 e serão classificados separadamente.


- O prestador deverá ter um painel inicial com uma visão consolidada de suas oportunidades e serviços contratados.
- O painel deverá apresentar solicitações abertas disponíveis para envio de propostas.
- O painel deverá apresentar as propostas enviadas pelo prestador e seus respectivos estados.
- O painel deverá destacar contratações aguardando a confirmação do pagamento inicial.
- O painel deverá apresentar serviços em andamento e serviços que aguardam a ação do prestador para informar a conclusão.
- O painel deverá apresentar serviços concluídos e o estado financeiro das contratações relacionadas, incluindo pagamentos pendentes quando aplicável.
- O painel deverá apresentar notificações recentes e permitir acessar a central de notificações.
- As informações exibidas deverão corresponder somente às propostas e contratações do prestador autenticado, além das solicitações abertas disponibilizadas publicamente para propostas.
- O painel deverá permitir navegar para os detalhes de cada item, respeitando as permissões de acesso.

## 11. Paginação e filtros

### 11.0. Classificação de escopo

**Todos os requisitos desta seção fazem parte do MVP**, incluindo:

- Paginação processada pelo back-end para listagens que possam retornar muitos registros, evitando carregar todos os resultados de uma só vez.
- Validação dos parâmetros de paginação e dos filtros recebidos.
- Retorno de metadados suficientes para navegação, como total de registros e páginas, quando aplicável.
- Filtros das solicitações próprias do cliente por estado e período de criação.
- Filtros das solicitações abertas disponíveis aos prestadores por categoria, modalidade e localização (cidade e estado), quando aplicável.
- Filtros das propostas do prestador por estado.
- Filtros das contratações do prestador por estado.
- Combinação de filtros quando fizer sentido para a listagem.
- Aplicação das regras de autorização e isolamento de dados no back-end antes da paginação e da apresentação dos resultados.

A ordenação padrão, os limites de tamanho de página e os demais parâmetros técnicos serão definidos na especificação técnica, sem retirar do MVP a funcionalidade de paginação e filtragem.


- As listagens que possam retornar muitos registros deverão utilizar paginação, evitando carregar todos os resultados de uma só vez.
- A paginação deverá ser processada no back-end, com parâmetros validados e metadados suficientes para a navegação entre páginas.
- As listagens do cliente deverão permitir filtrar solicitações próprias por estado e período de criação.
- As listagens de solicitações abertas disponíveis aos prestadores deverão permitir filtrar por categoria, modalidade e localização (cidade e estado), quando aplicável.
- As listagens de propostas do prestador deverão permitir filtrar pelo estado da proposta.
- As listagens de contratações do prestador deverão permitir filtrar pelo estado da contratação.
- Os filtros deverão poder ser combinados quando fizer sentido para a listagem, sem permitir acesso a registros de outros usuários.
- A autorização deverá ser aplicada no back-end antes da paginação e da apresentação dos resultados.
- A ordenação padrão, os limites de tamanho de página e os demais parâmetros técnicos serão definidos na especificação técnica.

## 12. Itens fora do MVP

Os itens abaixo não fazem parte do MVP e ficam reservados para evoluções futuras:

- **Favoritos de prestadores pelos clientes:** permitir que clientes salvem prestadores para consulta posterior.
- **Avaliações e comentários sobre prestadores:** permitir avaliações públicas e comentários após a prestação do serviço.

Esses recursos não são necessários para completar o fluxo principal da plataforma — solicitação, proposta, contratação, execução e pagamento — e sua ausência não impede o funcionamento do MVP.


- Favoritos de prestadores pelos clientes ficarão para uma evolução futura e não farão parte do MVP.
- Avaliações e comentários de clientes sobre prestadores serão considerados para uma evolução futura e não farão parte do MVP.

## 13. Registro de atividades e auditoria

### 13.0. Classificação de escopo

**Todo o sistema de registro de atividades e auditoria desta seção faz parte do MVP**, incluindo:

- Registro das operações relevantes realizadas por clientes, prestadores e administradores.
- Identificação do ator responsável, ação realizada, data/hora, tipo e identificador do recurso afetado e contexto necessário.
- Rastreamento de alterações relevantes, preservando valores anteriores e posteriores quando necessário.
- Controle de acesso aos registros conforme papel, permissão e finalidade.
- Proteção contra alterações ou exclusões não autorizadas.
- Exclusão de senhas, tokens, códigos de segurança de cartões, credenciais do gateway e demais dados sensíveis dos registros.
- Definição e aplicação de retenção compatível com obrigações legais e necessidades legítimas da plataforma.

Os prazos específicos de retenção, a política detalhada de acesso e os mecanismos técnicos serão definidos na especificação técnica, considerando a legislação aplicável. Isso não retira do MVP a implementação da auditoria e dos controles de proteção.


- A plataforma deverá manter registros de auditoria das operações relevantes realizadas por usuários e administradores.
- As atividades registradas deverão incluir, no mínimo:
  - Autenticação e encerramento de sessão, sem armazenar credenciais ou tokens.
  - Alterações relevantes nos dados da conta e do perfil.
  - Criação, edição e cancelamento de solicitações.
  - Envio, edição, retirada, aceitação e recusa de propostas.
  - Mudanças de estado das contratações e dos serviços.
  - Criação, atualização de estado, confirmação, falha e cancelamento de pagamentos.
  - Abertura, resposta e decisão de ocorrências.
  - Solicitações e resultados de reembolsos.
  - Ações administrativas relevantes, incluindo gestão de contas e permissões.
- Cada registro deverá conter, quando aplicável, o ator responsável, a ação realizada, a data e hora, o tipo e identificador do recurso afetado e o contexto necessário para compreender a operação.
- Os registros deverão permitir rastrear alterações relevantes, preservando informações anteriores e posteriores quando necessário.
- O acesso aos registros deverá ser restrito a pessoas e processos autorizados, conforme o papel e a finalidade.
- Senhas, tokens de autenticação, códigos de segurança de cartões, credenciais do gateway e outros dados sensíveis não deverão ser armazenados nos registros de auditoria.
- Os registros deverão ser protegidos contra alterações ou exclusões não autorizadas.
- Prazos de retenção, política de acesso e detalhes técnicos de implementação serão definidos na especificação técnica, considerando a legislação aplicável.

## 14. Próximos detalhamentos técnicos

As principais regras de negócio e decisões funcionais dos tópicos abaixo já foram estabelecidas nas seções anteriores. Portanto, eles não devem ser tratados como requisitos de produto ainda sem decisão. Antes da implementação, será necessário detalhar como essas regras serão atendidas tecnicamente.

- **Autenticação e autorização:** definir arquitetura de autenticação, estratégia de sessão e renovação, proteção de rotas, armazenamento seguro de credenciais e aplicação das permissões no back-end, respeitando os papéis e fluxos já definidos na seção 5.
- **Ocorrências e administração:** transformar as regras de análise, atribuição, impedimento, prazos, decisões, revisão e gestão de contas da seção 7 em permissões, operações, estados, validações e fluxos técnicos.
- **Reembolsos, falhas, expiração e novas tentativas:** detalhar os estados técnicos, tratamento de respostas inconclusivas, reconciliação antes de novas tentativas e rastreabilidade das operações, respeitando as políticas funcionais da seção 6 e as regras de pagamento.
- **Integração Juntos Se Faz Staging:** validar autenticação com o token obtido, criação e respostas simuladas de pagamentos, limites, tratamento de erros e persistência interna; manter documentadas as limitações de não persistência, ausência de pagamento real e ausência de entrega automática de webhooks comprovada, conforme a seção 4.6.
- **Notificações internas:** definir eventos de domínio, processamento assíncrono quando necessário, atualização de leitura, consultas, retenção e rotina de exclusão automática, respeitando as regras já estabelecidas na seção 8.
- **Auditoria e retenção:** definir formato dos eventos, armazenamento, controles de acesso, proteção, monitoramento e política de retenção aplicável, conforme a seção 13.
- **Operação e qualidade:** detalhar testes unitários, de integração e ponta a ponta, observabilidade, tratamento de falhas, configuração por ambiente, Docker/Compose e documentação necessária à execução e manutenção do sistema.

Esses detalhamentos não reduzem o escopo aprovado do MVP. Eles orientam o planejamento técnico e devem ser concluídos antes das respectivas implementações.
