# Mapa de Telas e Navegação

> Status: atualizado em 2026-12-01 para registrar os shells compartilhados público e autenticado, navegação por papel e acesso contextual às notificações. CI no SHA final, zoom e tecnologia assistiva permanecem pendentes.
> Escopo: aplicação web do MVP. Este documento organiza a experiência e não altera regras de negócio, permissões, estados ou prazos aprovados.

## 1. Objetivo

Manter uma referência única de todas as telas necessárias para que clientes, prestadores e administradores consigam percorrer as jornadas do Ponte. Para cada tela, registrar objetivo, perfil, conteúdo, ações, estados e navegação.

Uma rota existente não significa que a experiência esteja concluída. A implementação deve ser avaliada separadamente quanto a conteúdo, comportamento, responsividade, acessibilidade, estados e testes.

## 2. Como interpretar o status

- **Rota existente:** há um arquivo `page.tsx` correspondente na aplicação web.
- **Implementação presente:** a rota delega a um componente de tela/workspace. Isso não atesta que todos os cenários ou estados estejam completos.
- **Planejamento necessário:** a jornada exige uma tela/estado, mas não foi localizada uma rota dedicada no inventário atual.
- **Completo:** fluxo principal implementado e com evidência de teste automatizado pertinente; não significa auditoria visual/acessibilidade integral.
- **Parcial:** fluxo principal existe, mas foi identificada lacuna funcional, de navegação ou de estado.
- **Ausente:** rota/tela não localizada na aplicação web.
- **Bloqueado:** não foi possível avaliar por falta de acesso/ambiente/evidência necessária.
- **Proposta:** caminho ou organização sugeridos para discussão; não é autorização para criar uma nova regra ou rota pública.

A auditoria visual e funcional detalhada deverá atualizar os status com evidências de código e testes.

## 3. Perfis e áreas

| Perfil | Objetivo principal | Área de trabalho |
|---|---|---|
| Visitante | Conhecer a plataforma e criar/acessar uma conta | Início público, login e cadastro |
| Cliente | Publicar necessidades e contratar serviços | Solicitações, propostas recebidas, contratações, pagamentos e prestadores |
| Prestador | Encontrar oportunidades e executar serviços | Solicitações disponíveis, propostas enviadas, contratações e perfil profissional |
| Administrador | Analisar ocorrências, manifestações e decisões administrativas | Área administrativa restrita |
| Superadministrador | Além das ações administrativas, gerir contas e atribuições administrativas | Área administrativa e gestão de administradores |

A autorização deve continuar sendo aplicada no backend. Ocultar links na interface é apenas uma medida de apresentação, nunca substitui autorização.

### 3.1 Separação de layouts

- As rotas públicas ficam no grupo `app/(public)`: início, login, cadastro e revisão de bloqueio.
- As rotas autenticadas ficam no grupo `app/(authenticated)`: solicitações, propostas, contratos, prestadores, perfil, notificações, ocorrências e administração.
- Os grupos organizam layouts sem alterar as URLs públicas já existentes. O layout autenticado aguarda a verificação de sessão, redireciona visitantes ao login e envia contas com troca de senha obrigatória para `/auth/initial-password`.
- O shell autenticado mantém identidade e papel da conta, menu de navegação por perfil, opções de sessão e acesso contextual a notificações no cabeçalho. A API continua sendo a autoridade final de acesso.

## 4. Inventário das rotas existentes

Inventário obtido de `apps/web/src/app/**/page.tsx` na branch local `feat/mvp-final-delivery`.

| Rota | Tela | Perfil principal | Componente de tela | Situação observada |
|---|---|---|---|---|
| `/` | Início público e dashboard privado | Visitante, CLIENT, PROVIDER, ADMIN e SUPER_ADMIN | `HomeContent` em `PublicAppLayout`/`AuthenticatedAppLayout` | **Implementado** — landing ou dashboard conforme sessão, atalhos por papel e notificações no dashboard de CLIENT/PROVIDER |
| `/login` | Entrar | Visitante | `LoginForm` | **Completo no login básico** — autenticação e destino padrão testados; recuperação permanece desativada por decisão aprovada |
| `/register` | Criar conta | Visitante | `RegisterForm` | **Completo no cadastro básico** — cliente/prestador e perfil inicial cobertos por E2E; verificação simulada/desativada conforme ADR-0008 |
| `/requests` | Solicitações | Cliente e prestador | `ServiceRequestWorkspace` | **Parcial** — criação/listagem/cancelamento e filtros existem; loading e erro da lista tratados nesta branch; demais estados continuam em revisão |
| `/requests/[requestId]` | Detalhe da solicitação | Cliente e prestador autorizado | `RequestDetailWorkspace` | **Parcial** — detalhe, anexos e propostas implementados; estados de recurso inexistente/erro são pouco específicos |
| `/proposals` | Minhas propostas | Prestador | `MyProposalsWorkspace` | **Parcial** — lista/edição/retirada do prestador; propostas recebidas pelo cliente ficam no detalhe de cada solicitação |
| `/contracts` | Contratações | Cliente e prestador participante | `ContractWorkspace` | **Completo no escopo atual** — estados, pagamentos, tentativas, histórico e identificação de Staging |
| `/providers` | Encontrar prestadores | Cliente | `ProviderDirectory` | **Completo** — busca, filtros, paginação, vazio/erro e proteção por papel cobertos |
| `/providers/[providerId]` | Perfil público do prestador | Cliente | `ProviderPublicProfile` | **Completo no acesso aprovado** — perfil público sem dados privados; acesso restrito a CLIENT conforme FEAT-006 |
| `/profile` | Meu perfil profissional | Prestador | `ProviderProfileWorkspace` | **Completo no escopo atual** — edição, ativação/desativação e auditoria do perfil |
| `/notifications` | Central de notificações | Usuários autenticados | `NotificationWorkspace` | **Completo** — lista/paginação; no restante da área autenticada, o cabeçalho oferece um popover com prévias, leitura e link para a central |
| `/occurrences` | Minhas ocorrências | CLIENT e PROVIDER | Workspace de ocorrências | **Implementado** — listagem e abertura vinculada à contratação; jornada E2E integrada localmente |
| `/occurrences/[occurrenceId]` | Detalhe da ocorrência | Partes autorizadas e ADMIN atribuído | Detalhe de ocorrência | **Implementado** — mensagens, evidências, decisões e revisão cobertas na jornada E2E local |
| `/admin/occurrences` | Atribuição e fila administrativa | SUPER_ADMIN e ADMIN | Gestão administrativa de ocorrências | **Implementado** — atribuição exercitada no E2E; CI final pendente |
| `/admin/users` | Consulta, bloqueio e revisão de usuários | ADMIN e SUPER_ADMIN | Gestão administrativa de usuários | **Implementado** — pesquisa, bloqueio, pedido de revisão e revogação cobertos na jornada E2E local |
| `/admin/accounts` | Gestão de administradores | SUPER_ADMIN | Gestão de contas ADMIN | **Implementação presente** — provisionamento e primeiro acesso cobertos no E2E; validação de todas as operações pendente |
| `/account-review` | Solicitação/consulta de revisão de bloqueio | Usuário bloqueado | Revisão de conta | **Implementado** — pedido, código de consulta e decisão cobertos na jornada E2E local |
| `/auth/initial-password` | Troca de senha temporária | ADMIN e SUPER_ADMIN | Troca de senha inicial | **Implementado** — primeiro acesso exercitado no E2E local |

**Observação:** a existência da rota não comprova cobertura de todos os estados nem aprovação da CI. As jornadas E2E validam o fluxo principal de ocorrências, bloqueio de conta e revisão. A gestão de identidade/ativação/desativação de contas ADMIN ainda não tem cobertura E2E de todas as operações.


### 4.1 Resultado da auditoria estática — atualização 2026-12-01

A inspeção foi feita diretamente nos componentes e páginas em `apps/web/src/app`, nas bibliotecas cliente, nos guards de autenticação e nos testes E2E. “Completo” se refere ao fluxo principal aprovado e testado, não a uma certificação visual ou de acessibilidade.

| Rota | Status | Evidência principal |
|---|---|---|
| `/` | Implementado | `app/(public)/page.tsx`, `PublicAppLayout` e `HomeContent` alternam a landing e o dashboard após verificar sessão; CLIENT/PROVIDER recebem a caixa de notificações no conteúdo. |
| `/login` | Completo no login básico | `login-form.tsx` e `e2e/auth.spec.ts` validam autenticação e destino padrão. Recuperação está desativada pelo ADR-0008. |
| `/register` | Completo no cadastro básico | `register-form.tsx`, `e2e/auth.spec.ts` e `e2e/provider-registration.spec.ts` cobrem CLIENT/PROVIDER; verificação é simulada conforme decisão aprovada. |
| `/requests` | Parcial | `service-request-workspace.tsx` implementa criação/listagem/cancelamento e filtros; loading, vazio e erro inicial agora são estados distintos nesta branch. |
| `/requests/[requestId]` | Parcial | `request-detail-workspace.tsx` implementa detalhes, anexos e propostas; tratamento visual específico de 404/indisponibilidade é limitado. |
| `/proposals` | Parcial | `my-proposals-workspace.tsx` é somente a visão do prestador; o cliente consulta propostas recebidas dentro do detalhe da solicitação. |
| `/contracts` | Completo no escopo atual | `contract-workspace.tsx` apresenta contratação, pagamentos INITIAL/FINAL, tentativas e estados Staging. |
| `/providers` | Completo | `provider-directory.tsx` inclui filtros, paginação, vazio/erro e guard CLIENT; E2E em `e2e/provider-profiles.spec.ts`. |
| `/providers/[providerId]` | Completo no acesso aprovado | `provider-public-profile.tsx` mostra somente campos públicos e exige papel CLIENT conforme FEAT-006. |
| `/profile` | Completo no escopo atual | `provider-profile-workspace.tsx` permite editar, ativar/desativar e consultar auditoria; E2E de perfil. |
| `/notifications` | Completo | `notification-workspace.tsx` mantém a central paginada; `notification-bell.tsx` apresenta o popover ancorado abaixo do ícone nas demais telas autenticadas; `notification-inbox.tsx` apresenta prévias no dashboard CLIENT/PROVIDER. |
| `/occurrences` e `/occurrences/[occurrenceId]` | Implementado e validado na jornada principal | `e2e/occurrences.spec.ts` cobre abertura, resposta e evidência, múltiplos fatos, decisão inicial e revisão. |
| `/admin/occurrences` | Implementado e validado no fluxo de ocorrência | Atribuição de ADMIN e revisão por administrador distinto cobertas em `e2e/occurrences.spec.ts`. |
| `/admin/users` e `/account-review` | Implementado e validado na jornada principal | Busca/bloqueio de usuário, pedido de revisão, decisão por outro ADMIN e consulta do resultado cobertos em `e2e/occurrences.spec.ts`. |
| `/admin/accounts` | Implementação presente; cobertura E2E parcial | Provisionamento e primeiro acesso de ADMIN cobertos; atualização e desativação ainda sem E2E dedicado. |
| `/auth/initial-password` | Implementado e validado no fluxo administrativo | Troca obrigatória de senha temporária coberta em `e2e/occurrences.spec.ts`. |

### 4.2 Achados e lacunas identificados

**Estado de autenticação e carregamento**

- **Resolvido na FEAT-008:** `AuthProvider` diferencia sessão ausente de falha de infraestrutura e permite nova tentativa.
- **Resolvido na FEAT-008:** a listagem de solicitações apresenta estados distintos de carregamento, erro e vazio.

**Prioridade média — navegação e consistência entre papéis**

- `/proposals` lista somente propostas enviadas pelo prestador. O cliente consulta as recebidas em `/requests/[requestId]`; essa distribuição deve ficar explícita na navegação e no mapa, sem criar uma nova regra de negócio.
- O login envia CLIENT/PROVIDER para `/requests` e não preserva a rota protegida originalmente solicitada. Os E2E atuais validam o destino padrão, mas não o retorno a deep links.
- **Resolvido nesta atualização:** as rotas públicas e autenticadas usam grupos e layouts próprios, com navegação principal persistente e contextualizada pelo papel em todas as telas autenticadas.
- **Resolvido na FEAT-008:** falha do contador de notificações aparece como indisponibilidade, não como zero.

**Jornadas do MVP**

- **Resolvido na FEAT-009 nesta branch:** foram adicionadas telas para ocorrências, análise/atribuição administrativa, gestão de administradores e revisão de bloqueios. E2E integrado cobre a jornada de ocorrência e o ciclo básico de bloqueio/revisão; algumas operações de gestão de contas ADMIN ainda não têm E2E dedicado.
- Recuperação de senha e verificação real de e-mail não possuem telas operacionais; isso está de acordo com a decisão vigente do ADR-0008 (simulações desativadas), portanto não é bug da implementação atual. A ativação futura exige decisão e especificação próprias.

**Validação de interface**

- Os testes E2E existentes cobrem autenticação, solicitações/propostas, pagamentos, perfis e notificações. O cenário de pagamentos depende de `JUNTOS_SE_FAZ_API_TOKEN` e pode ser ignorado quando o secret não está configurado.
- **Resolvido parcialmente na FEAT-008:** screenshots foram revisados em viewport desktop/tablet/mobile, e a landing ganhou verificações automatizadas de contraste e foco por teclado. Zoom, leitor de tela e auditoria WCAG completa permanecem pendentes.
- O detalhe da solicitação ainda apresenta tratamento visual limitado para alguns estados de erro/404; não foi ampliado nesta entrega.


## 5. Especificação de experiência por tela

### 5.1 Início — `/`

**Objetivo:** ser o ponto de entrada claro para a plataforma, explicando a proposta de conectar clientes e prestadores e encaminhando cada pessoa à próxima ação adequada.

**Comportamento atualmente observado:** o layout público mantém marca, links de conteúdo e ações de login/cadastro; o layout autenticado mantém navegação por papel, nome/papel da conta, opções de sessão e conteúdo da rota selecionada.

**Conteúdo implementado:**
- Visitante: explicar em linguagem simples como funciona a contratação; apresentar etapas da jornada; destacar categorias/serviços sem prometer funcionalidades indisponíveis; oferecer ações de entrar e criar conta.
- Cliente autenticado: apresentar acesso rápido a solicitações, prestadores, contratações e prévias recentes de notificações; propostas recebidas permanecem no detalhe da solicitação.
- Prestador autenticado: apresentar acesso rápido a oportunidades, propostas, contratações, perfil e prévias recentes de notificações.
- Administrador/superadministrador: apresentar atalhos somente para os módulos administrativos disponíveis para o papel.
- Evitar transformar a página inicial num painel genérico com atalhos sem contexto. Se houver necessidade de indicadores, eles devem refletir dados reais e permissões do usuário.

**Estados:** sessão sendo verificada; visitante; usuário autenticado; erro ao carregar sessão; erro em ação de sessão. Não exibir conteúdo autenticado antes de concluir a verificação da sessão.

**Decisão aplicada:** a rota `/` atende visitantes com uma landing pública e apresenta o dashboard autenticado por papel. Os grupos de rota preservam as URLs e escolhem shells distintos. Clientes e prestadores consultam prévias de notificações no conteúdo do dashboard; nas outras telas autenticadas, o acesso é um ícone no cabeçalho que abre um popover abaixo dele.

### 5.2 Login — `/login`

**Objetivo:** autenticar o usuário com feedback claro e seguro.

**Conteúdo/ações:** formulário de credenciais; enviar; link para cadastro; recuperação de acesso quando o fluxo correspondente estiver disponível.

**Estados:** inicial; validação; enviando; credenciais inválidas/erro genérico; bloqueio ou limitação temporária quando aplicável; autenticação concluída; sessão já existente.

**Navegação:** após autenticação, seguir o destino permitido pelo fluxo de navegação e pelo papel do usuário; preservar retorno a uma rota originalmente solicitada somente quando seguro e autorizado. Não confiar em URL de retorno arbitrária.

**Limitação:** recuperação e redefinição de senha estão desativadas nesta versão conforme decisão aprovada; não apresentar o fluxo como disponível.

### 5.3 Cadastro — `/register`

**Objetivo:** criar conta e estabelecer o papel inicial conforme as opções permitidas pelo produto.

**Conteúdo/ações:** escolha de participação; dados necessários; senha e confirmação conforme implementação; aceite de termos, se definido; envio e feedback.

**Estados:** inicial; validação; enviando; sucesso; e-mail já cadastrado; dados inválidos; erro recuperável; fluxo de verificação de e-mail conforme configuração atual.

**Limitação:** verificação de e-mail está desativada/simulada nesta versão conforme ADR-0008.

### 5.4 Solicitações — `/requests`

**Objetivo:** permitir que cada perfil encontre e acompanhe as solicitações que pode acessar.

**Cliente:** listar solicitações próprias; criar solicitação; abrir detalhes; acompanhar situação e propostas; cancelar somente nos estados permitidos.

**Prestador:** explorar solicitações abertas disponíveis; filtrar por categoria e demais filtros aprovados; abrir detalhes; iniciar envio de proposta quando elegível.

**Estados:** carregando; lista com resultados; lista vazia com orientação contextual; filtros sem resultados; erro; paginação/carregamento adicional quando aplicável; solicitação encerrada/expirada.

**Ações e permissões:** os dados apresentados devem respeitar a propriedade e a visibilidade definida nos requisitos. A interface não deve expor endereço completo ou dados privados do cliente.

**Planejamento necessário:** deixar explícitas as diferenças de conteúdo e ações entre cliente e prestador, inclusive no mobile.

### 5.5 Detalhe da solicitação — `/requests/[requestId]`

**Objetivo:** apresentar contexto suficiente para acompanhar a solicitação ou decidir enviar uma proposta.

**Conteúdo:** título, descrição, categoria, modalidade, localização permitida, prazo desejado, anexos autorizados, estado e informações de publicação.

**Cliente:** acompanhar a própria solicitação, consultar propostas relacionadas e executar ações permitidas pelo estado.

**Prestador:** analisar solicitação disponível e enviar proposta se elegível; não visualizar dados privados que não devam ser públicos.

**Estados:** carregando; encontrada; não encontrada; acesso negado; encerrada/cancelada/expirada; erro; anexos indisponíveis; formulário de proposta aberto, validando, enviado ou com erro.

### 5.6 Propostas — `/proposals`

**Objetivo:** centralizar as propostas relacionadas ao usuário sem misturar ações de papéis diferentes.

**Cliente:** consultar propostas recebidas nas próprias solicitações; comparar valor, descrição e prazo; aceitar ou recusar proposta pendente.

**Prestador:** consultar propostas enviadas e seus estados; editar ou retirar somente quando permitido; acompanhar decisões.

**Estados:** carregando; com resultados; vazio; filtros sem resultados; erro; proposta pendente; aceita; recusada; retirada; cancelada; expirada; ação em andamento e resultado da ação.

**Comportamento atual:** `/proposals` lista as propostas enviadas pelo prestador; o cliente consulta propostas recebidas no detalhe da solicitação.

### 5.7 Contratações — `/contracts`

**Objetivo:** acompanhar o serviço contratado e as etapas financeiras relacionadas.

**Cliente:** visualizar prestador, escopo acordado, estado da execução, pagamentos do sinal e saldo, histórico e ações permitidas.

**Prestador:** visualizar serviços contratados, dados necessários à execução, estado dos pagamentos e ação de concluir serviço quando permitida.

**Estados visuais que devem ser explicados:** aguardando pagamento inicial; em andamento; serviço concluído/aguardando pagamento final; quitado; cancelado; pagamento pendente, em processamento, falho ou expirado conforme os estados reais do domínio.

**Requisitos de apresentação:** diferenciar claramente estado da contratação e estado de cada pagamento; indicar ambiente Sandbox/Staging quando aplicável; nunca apresentar pagamento como confirmado sem confirmação válida do gateway.

**Comportamento atual:** as contratações são apresentadas em cartões na mesma rota; pagamentos, cancelamentos e histórico permanecem vinculados a cada cartão.

### 5.8 Diretório de prestadores — `/providers`

**Objetivo:** ajudar clientes a encontrar prestadores relevantes.

**Conteúdo:** busca/filtros aprovados, cartões com informações públicas, estado de carregamento, resultados e paginação quando aplicável.

**Estados:** carregando; resultados; vazio; nenhum resultado para filtros; erro; filtros aplicados.

**Ações:** ajustar filtros e abrir perfil público. Não exibir informações privadas ou dados não disponibilizados para descoberta pública.

### 5.9 Perfil público do prestador — `/providers/[providerId]`

**Objetivo:** apresentar informações profissionais públicas para apoiar a decisão do cliente.

**Conteúdo:** nome/apresentação pública, descrição profissional, categorias/serviços e demais informações explicitamente públicas e existentes no modelo.

**Estados:** carregando; perfil encontrado; perfil indisponível/inativo; não encontrado; erro.

**Ações:** voltar à busca; iniciar contato/solicitação conforme capacidades existentes e regras aprovadas. Não inventar chat ou contratação direta se não fizer parte do fluxo implementado.

### 5.10 Meu perfil profissional — `/profile`

**Objetivo:** permitir que o prestador mantenha os dados profissionais e a visibilidade do perfil.

**Conteúdo/ações:** consultar e editar informações próprias; gerenciar categorias/serviços, apresentação, anexos ou demais campos suportados; controlar visibilidade conforme as regras existentes.

**Estados:** carregando; preenchido; salvando; salvo; erro de validação; erro de persistência; perfil incompleto, quando houver critério definido.

**Privacidade:** dados privados e de autenticação nunca devem aparecer no perfil público.

### 5.11 Notificações — `/notifications`

**Objetivo:** apresentar eventos relevantes e permitir acompanhar o contexto de cada notificação.

**Conteúdo/ações:** lista paginada; contador de não lidas; marcar uma como lida; marcar todas como lidas; abrir destino contextual somente após autorização.

**Estados:** carregando; lista; vazia; erro; não lidas; todas lidas; notificação expirada ou recurso contextual indisponível.

**Observação:** canais externos (e-mail, SMS e push) não devem ser sugeridos como disponíveis enquanto não implementados.

### 5.12 Lista de ocorrências — `/occurrences`

**Perfis:** CLIENT e PROVIDER participantes de uma contratação.

**Objetivo e ações:** consultar ocorrências próprias e registrar novo fato vinculado a uma contratação elegível. A abertura deve coletar motivo, descrição e evidências opcionais.

**Estados:** carregando; lista; vazia; erro; formulário inválido; envio em andamento; ocorrência criada.

### 5.13 Detalhe da ocorrência — `/occurrences/[occurrenceId]`

**Perfis:** partes autorizadas e administradores com permissão.

**Conteúdo/ações:** motivo, descrição, prazos, mensagens, anexos, histórico de decisões e, quando aplicável, solicitação de revisão. As partes podem responder e anexar evidências durante o período permitido. A ausência de resposta não deve ser apresentada como reconhecimento de culpa.

**Estados:** análise pendente; aguardando resposta; em análise; decisão registrada; revisão solicitada; encerrada; recurso indisponível ou sem autorização.

### 5.14 Gestão administrativa de ocorrências — `/admin/occurrences`

**Perfis:** ADMIN e SUPER_ADMIN, conforme a ação.

**Objetivo e ações:** consultar ocorrências e seus estados; SUPER_ADMIN pode atribuir ou reatribuir responsável. As ações administrativas devem ter justificativa e permanecer auditáveis. Decisões são humanas; o sistema não determina culpa automaticamente.

### 5.15 Governança administrativa — `/admin/users`, `/admin/accounts` e `/account-review`

**Atores:** ADMIN/SUPER_ADMIN consultam e gerenciam contas conforme suas permissões; SUPER_ADMIN gerencia contas ADMIN; usuários bloqueados podem solicitar revisão em `/account-review`.

**Estados e cuidados:** senha temporária exige troca no primeiro acesso; bloqueio não é removido automaticamente pelo pedido de revisão; o código de consulta deve ser apresentado uma única vez e guardado pelo usuário. A autorização deve ser validada no backend.

### 5.16 Troca da senha inicial — `/auth/initial-password`

**Perfis:** ADMIN e SUPER_ADMIN com senha temporária.

**Objetivo:** exigir a definição de uma senha permanente antes de permitir outras operações autenticadas. A ação deve revogar sessões associadas à senha temporária.

## 6. Limitações de experiência ainda presentes

As rotas principais das ocorrências e da administração estão disponíveis nesta branch. Permanecem as seguintes limitações deliberadas ou validações pendentes:

| Área necessária | Perfis | Experiência que precisa existir | Situação / observação |
|---|---|---|---|
| Recuperação e redefinição de senha | Visitante | Recuperar acesso por fluxo seguro | Desativada nesta versão conforme decisão aprovada |
| Verificação de e-mail | Usuário recém-cadastrado | Confirmar endereço e receber mensagens de verificação | Desativada/simulada nesta versão |
| Histórico financeiro | Cliente e prestador participante | Consultar pagamentos do sinal e saldo, status e referências | Disponível dentro de **Contratações**; cada pagamento tem estado próprio |
| Pagamentos e reembolsos reais | Cliente e prestador | Processar ou estornar dinheiro real | Fora do suporte do Gateway Staging; resultados são simulações |
| Notificações externas | Usuários | Receber e-mail, SMS ou push | Não implementadas; notificações são internas |
| Zoom e tecnologia assistiva | Todos os perfis | Usar fluxos essenciais com ampliação ou leitor de tela | Validação manual ainda pendente |

Esta tabela não autoriza inventar políticas, transições, prazos ou permissões. Quando a experiência depender de regra ainda não especificada, registrar a lacuna e encaminhar para decisão do responsável.

## 7. Navegação global

A estrutura de navegação deve ser consistente e adaptada ao perfil:

- Marca/início acessível em todas as áreas adequadas.
- Acesso às áreas de trabalho relevantes ao papel atual.
- Indicador e acesso a notificações para usuários autenticados, respeitando o estado da FEAT-007.
- Identificação da conta e ação de sair.
- Navegação móvel equivalente, sem remover ações essenciais.
- Estados ativos de navegação, foco por teclado e nomes acessíveis.
- Links profundos devem validar autenticação, autorização e existência do recurso no servidor.

**Proposta inicial de agrupamento:**

| Área | Cliente | Prestador | Administração |
|---|---|---|---|
| Início | Sim | Sim | Sim, conforme área implementada |
| Solicitações | Minhas solicitações | Explorar solicitações | Consulta conforme permissão aprovada |
| Propostas | Recebidas | Enviadas | Conforme necessidade/permissão aprovada |
| Contratações | Minhas contratações | Serviços contratados | Consulta conforme permissão aprovada |
| Prestadores | Buscar prestadores | Não aplicável como ação principal | Não aplicável como ação principal |
| Perfil | Dados de conta existentes | Perfil profissional | Conta administrativa |
| Notificações | Sim | Sim | Sim, conforme implementação |

A matriz acima é uma proposta de navegação, não uma alteração de autorização. A matriz definitiva deve refletir os requisitos e a implementação do backend.

## 8. Padrão obrigatório de estados de tela

Cada tela deve ser projetada e testada, quando aplicável, para:

1. Inicial/pronta.
2. Carregando (incluindo carregamento parcial quando necessário).
3. Sucesso com dados.
4. Vazia, com explicação e próxima ação contextual.
5. Busca/filtro sem resultados.
6. Erro recuperável, com ação de tentar novamente quando seguro.
7. Erro não recuperável, recurso não encontrado ou acesso negado.
8. Ação em andamento, com prevenção de submissões duplicadas.
9. Dados desatualizados, quando houver risco de decisão baseada em informação antiga.
10. Layout responsivo para desktop, tablet e mobile.

Estados devem refletir dados reais e respostas do backend; não mascarar falhas de integração como listas vazias.

## 9. Requisitos transversais de UX e qualidade

- Aplicar os princípios e critérios de `docs/05-design-system.md`.
- Usar linguagem clara em português brasileiro e explicar estados de negócio sem jargão interno.
- Manter acessibilidade por teclado, foco visível, semântica, rótulos, mensagens associadas aos campos e contraste adequado.
- Evitar depender exclusivamente de cor ou ícone para comunicar estado.
- Confirmar ações destrutivas e preservar histórico conforme requisitos.
- Mostrar valores, prazos e estados financeiros com precisão; indicar Sandbox/Staging de forma persistente quando aplicável.
- Preservar privacidade e autorização no servidor; não expor endereço, contato ou dados pessoais indevidos.
- Em telas pequenas, priorizar ações principais e evitar rolagem horizontal desnecessária.
- Não adicionar gráficos, indicadores ou números sem fonte de dados real e significado definido.

## 10. Relação com requisitos e implementação

Cada tela deverá ser vinculada aos requisitos funcionais correspondentes em `docs/02-functional-requirements.md`, às regras de domínio, aos endpoints e aos testes. Quando uma tela cobrir vários requisitos, registrar todos os IDs relevantes no checklist de auditoria.

A implementação de cada tela deverá ter:
- critérios de aceite observáveis;
- testes unitários de componentes/lógica quando pertinentes;
- testes de integração para chamadas e permissões;
- E2E das jornadas críticas;
- validação de acessibilidade e responsividade;
- evidência de estados vazios, erro e carregamento.

## 11. Próximas etapas de trabalho

Próximos passos de validação, sem ampliar o escopo do MVP:

1. Validar a CI no SHA final da branch quando ela for publicada para revisão.
2. Concluir a revisão de zoom, leitor de tela e acessibilidade manual dos fluxos essenciais.
3. Considerar E2E adicional para atualização/desativação de contas ADMIN somente se esses caminhos forem exigidos como jornadas de aceite do MVP.
4. Atualizar este mapa quando rotas, telas ou decisões de produto mudarem.

## 12. Fontes consultadas

- `apps/web/src/app/**/page.tsx` e workspaces correspondentes na branch `main`.
- `docs/01-product-definition.md`.
- `docs/02-functional-requirements.md`.
- `docs/05-design-system.md`.
- `docs/11-development-guidelines.md`.
- `docs/known-issues-and-resolutions.md`.

Este documento é um mapa de planejamento. Não substitui os requisitos funcionais, ADRs, regras de autorização, contratos de API ou critérios de aceite das Features.


## 13. Shells públicos e autenticados

Os grupos de rota `(public)` e `(authenticated)` separam apresentação e navegação sem alterar os caminhos existentes nem criar permissões ou regras de negócio.

### Visitante — página pública

- Proposta de valor clara para clientes e prestadores.
- CTA principal para cadastro e acesso secundário para login.
- Explicação em três etapas alinhada ao fluxo existente: solicitação, propostas e contratação.
- Categorias apresentadas exclusivamente a partir do catálogo já existente.
- Não apresenta métricas, avaliações, depoimentos, garantias, preços ou promessas ainda não suportados pelo produto.
- Se a consulta de sessão falhar, mantém a apresentação pública e oferece nova tentativa; não assume que uma falha de API equivale a logout.
- Login, cadastro e revisão de bloqueio usam o cabeçalho público compartilhado.

### Usuário autenticado — início privado

- CLIENT: atalhos para solicitações, prestadores e contratações, além de uma caixa com prévias recentes de notificações e link para a central.
- PROVIDER: atalhos para oportunidades, propostas, contratações e perfil, além da mesma caixa de notificações.
- ADMIN/SUPER_ADMIN: atalhos apenas para os módulos disponíveis ao papel; a navegação no cabeçalho segue as permissões de apresentação já existentes.
- Em outras telas autenticadas, o cabeçalho apresenta somente o ícone de notificações; seu popover abre abaixo do ícone, permite abrir/ler notificações, marcar todas como lidas, fechar com Escape e ir à central completa.
- Estados de erro da consulta de sessão, da contagem e da lista de notificações são distintos de estados vazios.
- Ações de encerrar sessões e sair ficam no menu da conta do cabeçalho.

### Qualidade e validação

- Layout inspecionado em navegador nos viewports 1440×900, 768×1024 e 390×844; sem overflow horizontal aparente.
- Estados de erro da consulta de sessão e do contador de notificações são distintos de estados vazios.
- E2E cobre a apresentação pública e os atalhos de CLIENT/PROVIDER.
- E2E verifica separação dos cabeçalhos, shell persistente entre rotas, popover posicionado abaixo do ícone e notificações no dashboard.
- Contraste de texto e foco por teclado da landing passaram verificações automatizadas WCAG AA; auditoria completa e validação por tecnologia assistiva permanecem pendentes.


- **Primeiro acesso administrativo:** após login com senha temporária, o frontend atualiza o estado do AuthProvider antes de navegar para `/auth/initial-password`; após a troca, consulta novamente a sessão revogada para limpar o usuário antigo do contexto antes de voltar ao login. A jornada E2E cobre a troca obrigatória de senha.
