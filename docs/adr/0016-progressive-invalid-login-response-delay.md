# ADR-0016 — Atraso progressivo para tentativas inválidas durante penalidade de autenticação

- **Estado:** Accepted
- **Data:** 2026-11-29
- **Relacionada:** ADR-0013 — Limitação progressiva de tentativas de autenticação

## Contexto

A alternativa B aprovada no ADR-0013 determina que uma penalidade automática não rejeite antecipadamente uma tentativa de login: credenciais corretas devem continuar elegíveis à autenticação, mesmo quando a chave de conta ou IP estiver penalizada. Isso exige verificar a senha antes de concluir se a tentativa é válida.

Sem um controle adicional, tentativas inválidas repetidas durante a penalidade poderiam continuar consumindo recursos de verificação Argon2id sem redução efetiva de cadência. Rejeitar antecipadamente todas as tentativas penalizadas impediria também o login legítimo e contrariaria a alternativa B.

## Alternativas consideradas

- **Rejeição antecipada durante a penalidade:** simples e reduz consumo, mas impede credenciais corretas e contradiz a alternativa B.
- **Somente registrar novas falhas:** preserva o login válido, mas não reduz a cadência de tentativas inválidas nem o custo repetido de Argon2id.
- **Atraso progressivo após confirmar credenciais inválidas:** mantém a verificação necessária à alternativa B e reduz a cadência das respostas inválidas; exige limites de concorrência e de respostas em espera.
- **Aumentar o custo do Argon2id progressivamente:** pode elevar o custo do atacante, mas também aumenta diretamente o risco de exaustão de CPU/memória e degradação para usuários legítimos.

## Decisão

Adotar atraso progressivo de resposta **somente depois que a verificação de credenciais confirmar uma senha inválida**, quando houver penalidade automática ativa para a chave de conta ou IP aplicável.

1. A requisição não será rejeitada antecipadamente apenas por causa da penalidade automática. O backend verificará as credenciais conforme a alternativa B, respeitados os controles gerais de admissão.
2. Se as credenciais forem válidas, não será aplicado atraso artificial decorrente desta política; a autenticação seguirá sujeita às restrições independentes já aprovadas, como bloqueio administrativo e controles gerais de admissão.
3. Se a senha for inválida e houver penalidade automática ativa, a resposta será postergada pelo intervalo progressivo aprovado abaixo.
4. Falhas ocorridas durante a penalidade poderão avançar somente o estado de cadência do atraso. Elas não avançarão níveis, não reiniciarão ciclos e não estenderão nem prolongarão a penalidade ativa do ADR-0013.
5. O atraso será assíncrono e não bloqueará a thread/event loop. A quantidade de verificações Argon2id simultâneas, requisições aguardando admissão e respostas aguardando atraso deverá ser limitada.
6. Respostas públicas permanecerão genéricas e não revelarão existência de conta, chave penalizada, nível, contador, duração ou motivo interno. O atraso não deverá criar diferenças observáveis que permitam enumeração de contas.
7. Atualizações concorrentes deverão ser consistentes e identificadores de conta/IP protegidos conforme o ADR-0013.

### Parâmetros aprovados pelo responsável — 2026-11-29

| Falha inválida durante penalidade | Atraso adicional |
|---|---:|
| 1ª | 250 ms |
| 2ª | 500 ms |
| 3ª | 1 segundo |
| 4ª | 2 segundos |
| 5ª e seguintes | 2 segundos (teto) |

Regras complementares aprovadas:

- O atraso é aplicado somente após a confirmação de senha inválida durante uma penalidade ativa.
- Credenciais corretas não recebem atraso artificial desta política.
- A cadência é mantida independentemente para as chaves de conta e IP.
- Quando ambas as chaves estiverem penalizadas, aplica-se o maior atraso calculado; os atrasos não são somados.
- A cadência de uma chave é reiniciada após 15 minutos sem falhas durante a penalidade ativa.
- O estado de cadência não altera o nível, o contador ou o prazo da penalidade do ADR-0013.

### Controles de admissão e capacidade aprovados — 2026-11-29

| Controle | Limite inicial |
|---|---:|
| Verificações Argon2id simultâneas | 4 |
| Requisições aguardando admissão | 8 |
| Espera máxima na fila de admissão | 2 segundos |

- A admissão será independente da penalidade automática e ocorrerá antes do cálculo/verificação Argon2id.
- A espera na fila será limitada por quantidade e tempo.
- Quando a fila estiver cheia ou a espera máxima expirar, a requisição será recusada com resposta genérica de indisponibilidade temporária, sem revelar o estado de autenticação.
- Os valores são baseline inicial, não resultado de benchmark. Deverão ser avaliados em testes de carga no runtime oficial antes de produção.
- A capacidade máxima de respostas aguardando atraso foi aprovada: 32 por instância, sem fila adicional, com timeout de 3 segundos, saturação HTTP 503 e cancelamento/liberação de recursos conforme o complemento técnico ao final desta ADR.

## Identificação de conta e origem — decisões aprovadas em 2026-11-29

- Derivar identificadores protegidos por HMAC-SHA-256 a partir do e-mail normalizado e do endereço IP normalizado.
- Utilizar chaves derivadas separadas por finalidade, com segredo mantido fora do banco e do repositório.
- Para IP, utilizar o endereço IPv4/IPv6 exato; não agrupar por prefixo nesta etapa.
- Confiar em `Forwarded`/`X-Forwarded-For` somente quando a conexão vier de proxy explicitamente confiável e configurado. Caso contrário, usar o endereço remoto observado pelo servidor.
- A normalização de e-mail deverá ser idêntica à utilizada no cadastro.

A estratégia de rotação HMAC, compatibilidade entre versões e retenção/limpeza dos estados está definida nas ADRs 0013 e 0018.

## Indisponibilidade do PostgreSQL — decisão aprovada em 2026-11-29

Adotar comportamento **fail-closed** para autenticação quando o PostgreSQL estiver indisponível ou não for possível consultar/atualizar com segurança os estados e controles obrigatórios. Não autenticar ignorando a proteção nem recorrer a estado volátil local como substituto. A API deverá responder com erro genérico de indisponibilidade temporária, sem expor detalhes internos.

## Pendências antes da implementação

- Concluir a integração do mecanismo de atraso ao fluxo de login e testar saturação HTTP 503, timeout, cancelamento e liberação de recursos.
- Implementar e testar os limites específicos aprovados para verificação de e-mail e recuperação de senha.
- Validar em teste de carga a capacidade Argon2id e o impacto dos limites de admissão em credenciais corretas.
- Detalhar observabilidade/auditoria sem registrar senhas, tokens, cookies ou identificadores brutos desnecessários.

Esta ADR está **Accepted** após a aprovação da capacidade de respostas aguardando atraso e dos detalhes operacionais. O mecanismo de espera limitada, cancelamento e resposta genérica HTTP 503 foi implementado na TASK-014, mas ainda não está integrado ao fluxo de login. Testes, integração HTTP de cancelamento e calibração de carga permanecem pendentes.

## Consequências

### Benefícios esperados

- Mantém a possibilidade de autenticação com credenciais corretas durante penalidade automática.
- Reduz a cadência de respostas para tentativas inválidas repetidas durante a penalidade.
- Separa o controle de cadência da progressão e duração das penalidades do ADR-0013.
- Evita bloqueio deliberado de todas as tentativas penalizadas antes de verificar a senha.
- Limita inicialmente o custo simultâneo do Argon2id e a espera por admissão.

### Custos, riscos e cuidados

- A verificação Argon2id continua necessária antes de identificar uma senha inválida e, portanto, continua consumindo CPU/memória.
- Uma resposta postergada mantém recursos associados à requisição/conexão até sua conclusão; o limite aprovado é 32 respostas aguardando atraso por instância, com cancelamento e liberação imediata.
- Limites de admissão muito restritivos podem afetar usuários legítimos, inclusive aqueles com credenciais corretas. A calibração deve considerar esse impacto e não pode ser confundida com a penalidade automática.
- O estado adicional de cadência precisa de proteção contra enumeração, abuso distribuído, concorrência e crescimento indefinido.
- Não registrar senhas, cookies, tokens ou identificadores brutos desnecessários em logs.
- A política não substitui limites específicos para verificação de e-mail e recuperação de senha.

## Revisão

Reavaliar a decisão após testes de carga, concorrência, abuso distribuído, latência e falsos positivos. A decisão deverá ser revista se o atraso não reduzir a cadência de tentativas inválidas, se produzir diferenças exploráveis para enumeração ou se degradar de forma desproporcional a autenticação legítima.

Os parâmetros aprovados são decisões documentais. Esta ADR não representa implementação nem evidência de teste funcional.


## Complemento técnico aprovado — 2026-11-29 (capacidade e ciclo de vida das respostas)

O responsável aprovou os seguintes limites operacionais para o atraso progressivo:

- Máximo de 32 respostas simultaneamente aguardando atraso por instância da API.
- Não haverá fila adicional de respostas atrasadas. Ao atingir a capacidade, novas requisições receberão indisponibilidade temporária genérica HTTP 503.
- O atraso será implementado com temporizador assíncrono, sem bloquear o event loop.
- Timeout máximo de 3 segundos para a etapa de atraso.
- Cancelar o temporizador e liberar imediatamente a posição quando o cliente desconectar ou a requisição for cancelada.
- Liberar a posição em todos os caminhos: resposta concluída, erro, timeout e cancelamento.
- O atraso somente será aplicado depois de Argon2id confirmar senha inválida durante penalidade automática. Credenciais válidas não receberão atraso artificial.
- A saturação não poderá revelar se o limite foi acionado por conta, IP ou estado de penalidade.

O limite de 32 é um parâmetro inicial por processo, sujeito a teste de carga e calibração antes de produção. O atraso permanece conforme a progressão já aprovada: 250 ms, 500 ms, 1 s e teto de 2 s; a cadência reinicia após 15 minutos sem falhas durante a penalidade, e quando conta e IP estiverem penalizados será aplicado o maior atraso, não a soma.

A ADR-0016 passa a Accepted após a aprovação dos parâmetros operacionais. Isso não representa implementação nem aprovação para produção. Testes de carga, concorrência, cancelamento e liberação de recursos são obrigatórios na entrega da FEAT-003.
