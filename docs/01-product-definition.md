# Definição do Produto

> Status: definição inicial  
> Projeto: desafio técnico — Desenvolvedor Full Stack Júnior

## 1. Visão geral

A aplicação será uma plataforma de contratação de serviços baseada em solicitações de orçamento. Clientes descrevem o serviço de que precisam, prestadores analisam as solicitações e enviam propostas com preço e prazo. Quando o cliente aceita uma proposta, a contratação é realizada com pagamento dividido em duas etapas.

O produto chama-se **Ponte**.

## 2. Problema e proposta de valor

A plataforma busca organizar o processo de contratação de serviços em um único ambiente, conectando clientes e prestadores e oferecendo clareza sobre solicitações, propostas, contratações e pagamentos.

## 3. Objetivo do produto

Entregar uma aplicação web funcional que demonstre:

- Fluxos distintos para clientes e prestadores;
- Criação e acompanhamento de solicitações de serviço;
- Envio e decisão sobre propostas comerciais;
- Criação e acompanhamento de pagamentos por meio de um gateway em ambiente Sandbox/Staging;
- Persistência dos dados e consistência dos estados da contratação e das transações.

O objetivo de qualidade é buscar a maior pontuação possível em todos os critérios do desafio: funcionalidade, integração com gateway, organização e qualidade do código, segurança e validação, experiência do usuário e documentação.

## 4. Princípios de execução e qualidade

- Planejar os requisitos e as decisões técnicas antes de implementar funcionalidades relevantes.
- Relacionar cada critério de avaliação a funcionalidades, testes e evidências verificáveis.
- Desenvolver e testar incrementalmente, mantendo o sistema executável.
- Priorizar integração real em Sandbox/Staging, sem simular confirmações de pagamento como se fossem reais.
- Aplicar autenticação, autorização por perfil, validação de entradas, tratamento consistente de erros e proteção de credenciais.
- Avaliar diferenciais do desafio pelo impacto na avaliação, risco e custo de implementação.
- Manter a documentação alinhada ao comportamento efetivamente implementado.
- Registrar o uso de ferramentas de IA, as etapas em que foram utilizadas e as revisões e validações realizadas pelo candidato.

A meta de buscar pontuação máxima orienta o planejamento, mas não representa garantia de nota. A qualidade será demonstrada por funcionalidades concluídas, testes e evidências de execução.

## 5. Perfis de usuário

### Cliente

- Cadastrar e acompanhar suas solicitações;
- Consultar propostas recebidas;
- Aceitar ou recusar propostas;
- Iniciar o pagamento do sinal e acompanhar sua confirmação;
- Acompanhar a execução do serviço;
- Iniciar o pagamento do saldo após a conclusão e acompanhar sua confirmação.

### Prestador

- Consultar solicitações disponíveis;
- Analisar os detalhes de uma solicitação;
- Enviar propostas com valor, descrição e prazo estimado;
- Acompanhar propostas enviadas e contratações aceitas;
- Atualizar o serviço para concluído.

### Administrador

- Consultar e analisar ocorrências e manifestações;
- Solicitar esclarecimentos e avaliar evidências apresentadas pelas partes;
- Registrar decisões justificadas e analisar pedidos de revisão;
- Executar ações de moderação e acompanhamento administrativo conforme suas permissões.

O perfil SUPER_ADMIN também poderá gerenciar contas administrativas e atribuições, respeitando as regras de autorização, impedimento e auditoria definidas nos requisitos funcionais.

## 6. Jornada principal

1. O cliente cria uma solicitação, descrevendo o serviço desejado e as informações necessárias.
2. O prestador consulta solicitações disponíveis e seleciona uma para avaliar.
3. O prestador envia uma proposta contendo, no mínimo, valor total, descrição e prazo estimado.
4. O cliente analisa a proposta e pode aceitá-la ou recusá-la.
5. Ao aceitar, o sistema cria a contratação no estado `AWAITING_INITIAL_PAYMENT` e disponibiliza a cobrança do sinal.
6. O cliente inicia o pagamento do sinal. A contratação só passa para `IN_PROGRESS` após a confirmação válida do gateway; então o serviço pode ser executado.
7. Ao terminar o serviço, o prestador atualiza a contratação para concluída.
8. O sistema disponibiliza a cobrança do saldo ao cliente.
9. Após a confirmação do pagamento final, a contratação fica financeiramente quitada.

## 7. Regra de pagamento

O valor total aceito pelo cliente será dividido em duas cobranças independentes:

- **Sinal: 50%** do valor total, devido no momento da contratação;
- **Saldo: 50%** do valor total, devido após a conclusão do serviço.

Exemplo: para uma proposta de R$ 1.000,00, serão cobrados R$ 500,00 na contratação e R$ 500,00 após a conclusão.

Cada etapa deverá possuir seu próprio registro de pagamento e status. O cliente inicia a tentativa de pagamento, mas a aplicação só deverá considerar a etapa paga após receber e validar a confirmação correspondente do gateway, por webhook, consulta à API ou combinação dos mecanismos, conforme os recursos documentados e a integração adotada. A interface nunca poderá declarar um pagamento como confirmado apenas com base no retorno do navegador ou em uma ação do usuário.

Nesta versão do produto, as duas cobranças serão tratadas como transações independentes. Não está previsto implementar divisão automática de valores, carteira digital, custódia ou repasse financeiro ao prestador.

## 8. Escopo do MVP

O MVP deverá ser funcional e completo em relação aos processos centrais da plataforma. Não será apenas uma demonstração isolada do gateway: os perfis envolvidos deverão percorrer a jornada de solicitação, proposta, contratação, execução, pagamento e acompanhamento, com regras de negócio, permissões, persistência e tratamento dos caminhos alternativos necessários.

Fazem parte do MVP:

- Cadastro, autenticação, verificação de e-mail em fluxo local/simulado e recuperação de acesso conforme os requisitos funcionais;
- Perfis e permissões de cliente, prestador e administração, incluindo operações administrativas necessárias ao funcionamento seguro;
- Perfil e consulta de prestadores;
- Criação, consulta, edição quando permitida, cancelamento e expiração de solicitações;
- Envio, edição, retirada, consulta, aceitação e recusa de propostas;
- Criação e acompanhamento da contratação e execução do serviço;
- Pagamento do sinal e do saldo em Sandbox/Staging, incluindo criação, consulta, reconciliação, falhas, expiração e novas tentativas seguras;
- Webhooks, quando disponibilizados e documentados pelo gateway escolhido;
- Histórico financeiro e de contratações;
- Cancelamentos, ocorrências, manifestações, análise administrativa, revisão e tratamento de reembolsos conforme as regras aprovadas e as capacidades do gateway;
- Notificações internas necessárias para comunicar eventos e prazos;
- Painéis de cliente, prestador e administração necessários para executar e acompanhar os processos;
- Validação, autorização no back-end, auditoria, tratamento de erros, segurança e consistência dos estados;
- Testes automatizados unitários, de integração e E2E para os cenários implementados;
- Docker e Docker Compose;
- Documentação da API;
- Interface responsiva e acessível para os fluxos previstos.

A implementação deverá respeitar as limitações reais do gateway. Recursos não suportados deverão ser documentados e tratados por fluxo seguro, sem simular confirmações ou resultados financeiros.

## 9. Fora do MVP

Ficam para evoluções futuras funcionalidades que agregam valor, mas não são necessárias para completar os processos operacionais centrais, por exemplo:

- Avaliações, notas, comentários e reputação;
- Favoritos e listas personalizadas;
- Chat em tempo real;
- Sistema de comissões, carteira digital, custódia ou repasses automáticos;
- Parcelamento e negociação de contrapropostas;
- Aplicativos móveis nativos.

A exclusão de uma funcionalidade deverá ser justificada por não comprometer a conclusão segura e consistente dos fluxos centrais. Não deverão ser removidos apenas por conveniência caminhos alternativos necessários, como falhas, cancelamentos, expiração, autorização, ocorrências e reconciliação de pagamentos.

## 10. Entregáveis de qualidade e documentação

A entrega incluirá testes automatizados unitários, de integração e E2E, Docker/Docker Compose, documentação da API e documentação técnica organizada. Cada implementação deverá ter seu checklist de implementação preenchido, com requisitos relacionados, cenários, testes executados, resultados e evidências. O guia de implementação funcionará como registro de check-in de todas as entregas.

Os documentos do projeto incluirão definição do produto, requisitos funcionais, guia de implementação e check-in, arquitetura e decisões arquiteturais, Design System, documentação da API, estratégia e matriz de testes, guia de ambiente/operação e, ao final, guia do usuário em linguagem não técnica.

A documentação deverá refletir o comportamento realmente implementado. Itens planejados não poderão ser apresentados como funcionalidades disponíveis.

## 11. Gateway de pagamento e premissas técnicas

O gateway selecionado para o desafio é o **Juntos Se Faz Gateway**, utilizando exclusivamente o ambiente **Staging**. O token de API de Staging já foi obtido e deverá ser configurado localmente no backend. O token não deve ser incluído nesta documentação, no código-fonte, em commits, logs, screenshots ou no frontend.

A integração tem finalidade demonstrativa e de validação técnica. A documentação oficial caracteriza o Staging como um ambiente de operações simuladas, sem persistência dos recursos e sem movimentação de dinheiro real. Portanto, a integração comprova comunicação autenticada com uma API externa e o tratamento das respostas simuladas, mas não comprova processamento financeiro real.

### 11.1. Referência técnica e autenticação

- **Documentação oficial:** [Juntos Se Faz — Gateway API v1](https://www.juntosefaz.com.br/gateway/docs).
- **Página do gateway:** [Juntos Se Faz — Gateway](https://www.juntosefaz.com.br/gateway).
- **Base URL:** `https://www.juntosefaz.com.br/gateway/api/v1`.
- **Autenticação:** cabeçalho `Authorization: Bearer <token>`.
- **Formato:** JSON, com `Content-Type: application/json` nas requisições com corpo.
- **Limite publicado:** 120 requisições por minuto por IP.
- **Credencial local:** variável de ambiente `JUNTOS_SE_FAZ_API_TOKEN`, mantida somente no backend e em ambiente local seguro. O arquivo `.env.example` deverá conter apenas um valor ilustrativo, nunca o token real.

### 11.2. Operações e comportamento documentado

A API v1 documenta 282 operações distribuídas em recursos. Para o escopo inicial, a integração deverá se concentrar no recurso `payments`:

- `POST /payments`: retorna uma resposta simulada de criação, normalmente HTTP 201.
- `GET /payments`: retorna uma lista demonstrativa; não representa consulta persistida das transações criadas anteriormente.
- `GET /payments/:id`: retorna uma resposta demonstrativa baseada no ID informado; não recupera um registro anteriormente persistido.
- `POST /payments/:id/approve`, `/decline`, `/cancel`, `/refund` e `/expire`: simulam ações e estados, sem persistir alterações nem validar a transição a partir do estado anterior.

O corpo de criação pode incluir `amount`, `currency`, `reference` e `method`. A documentação informa que os campos são amplamente permissivos: campos desconhecidos são ignorados, não há schema específico por recurso e a validação publicada de `amount` ocorre nas operações POST de criação. A aplicação deverá realizar validação rigorosa própria, independentemente da validação limitada do Staging.

Os estados de criação documentados incluem `pending`, `approved`, `declined` e `failed`. A resposta identifica o ambiente com `environment: "staging"` e `simulated: true`. Para PIX, a API pode retornar `pix_code`, mas o próprio valor é explicitamente não pagável.

### 11.3. Estratégia de integração do produto

O backend será responsável por toda comunicação com o gateway. O frontend nunca receberá o token nem fará chamadas diretas à API externa.

O banco de dados da aplicação será a fonte persistente para solicitações, contratações, etapas de pagamento, tentativas e histórico. Cada contratação continuará possuindo duas etapas independentes:

- **INITIAL:** 50% do valor total, após a aceitação da proposta.
- **FINAL:** 50% restantes, após a conclusão do serviço.

Cada etapa terá identificador interno e referência própria enviada ao gateway. Os valores serão armazenados em centavos inteiros; o sinal será arredondado para baixo quando necessário e o saldo corresponderá à diferença exata.

Como o Staging não persiste pagamentos, os registros internos não poderão depender de consultas posteriores ao gateway para reconstruir o histórico. A resposta externa deverá ser armazenada como evidência técnica da tentativa, com os campos necessários e sem credenciais ou dados sensíveis.

### 11.4. Estados simulados, segurança e limites

Toda resposta deverá ser interpretada considerando os campos `environment` e `simulated`. O sistema deverá identificar claramente que as operações ocorreram em Staging e que os resultados são simulados. Uma resposta `approved` nesse ambiente não representa recebimento de dinheiro real.

As ações de aprovação, recusa, cancelamento, expiração e reembolso disponibilizadas pela API são simulações sem validação de transição. Elas não devem ser tratadas como prova de um fluxo financeiro real nem como substitutas das regras de domínio implementadas e testadas no backend.

A documentação apresenta um recurso chamado `webhooks`, mas as operações exibidas são respostas simuladas de criação/atualização de recurso. Não há evidência documental suficiente de entrega automática de eventos HTTP para uma URL externa, assinatura de webhook ou mecanismo de retry. Portanto, não será afirmado que há webhook funcional do gateway. A aplicação poderá manter testes locais do endpoint receptor e do processamento idempotente, identificados como testes internos, até que a entrega real seja comprovada.

O recurso `refunds` também está disponível como simulação, mas não comprova execução de estorno financeiro. A aplicação deverá distinguir solicitação simulada de reembolso de um reembolso real concluído.

### 11.5. Pendências de validação e critérios de evidência

Com o token de Staging disponível, as próximas verificações técnicas são:

1. Confirmar autenticação com uma requisição segura a `GET /payments`.
2. Criar uma resposta simulada com `POST /payments`, utilizando dados fictícios.
3. Verificar as respostas para `pending`, `approved`, `declined` e `failed`.
4. Verificar o comportamento demonstrativo de consulta por ID e por referência.
5. Verificar os endpoints de ações simuladas necessários aos testes.
6. Registrar exemplos sanitizados de requisição/resposta, status HTTP e data do teste, sem incluir o token.
7. Documentar explicitamente as limitações de não persistência, não pagamento e ausência de webhook com entrega comprovada.

A integração será considerada tecnicamente validada quando a aplicação realizar chamadas autenticadas ao Staging, tratar as respostas e erros, persistir seu próprio histórico e identificar os resultados como simulados. Isso não deverá ser descrito como processamento de pagamentos reais ou confirmação financeira efetiva.

## 12. Critério de sucesso

O produto será considerado funcional quando clientes e prestadores conseguirem percorrer a jornada de solicitação, proposta, contratação, execução e pagamento, com os dados persistidos e os estados refletindo corretamente as confirmações do gateway. Isso inclui tratar de forma consistente os caminhos alternativos previstos no MVP, como falhas e novas tentativas de pagamento, expiração de prazos, cancelamentos, ocorrências, decisões administrativas, reembolsos e reconciliação de transações. Nenhum estado financeiro poderá ser considerado concluído sem a confirmação correspondente do gateway.
