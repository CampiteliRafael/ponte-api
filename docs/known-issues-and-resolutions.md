# Histórico de erros e resoluções

Este documento registra falhas relevantes encontradas durante o desenvolvimento e operação do Ponte. É uma referência técnica obrigatória para evitar repetição de incidentes e preservar conhecimento entre Features.

## Como registrar

Para cada incidente relevante, documente identificador, data, branch/PR e evidência; sintoma e impacto; causa raiz comprovada (ou estado de investigação); correção e arquivos/commits; testes de regressão e resultado real; prevenção e lições reutilizáveis.

Não registre hipóteses como fatos. Não remova incidentes resolvidos: acrescente atualizações com data e evidências.

---

## ERR-001 — Falha de injeção do NotificationService na inicialização do AppModule

- **Data:** 2026-12-01
- **Contexto:** FEAT-007, PR #44, branch `feat/FEAT-007-internal-notifications`.
- **Evidência inicial:** GitHub Actions run #1045 (ID `46545018635`), job `142293384097`. Inicialmente, 35 arquivos passaram, 237 testes passaram e duas suítes de integração falharam com workers encerrados por `SIGABRT`.
- **Sintoma:** `authentication-http.integration.spec.ts` e `database-health.integration.spec.ts` não conseguiam inicializar o `AppModule`. O comportamento padrão do NestJS abortava o processo durante a falha de bootstrap e ocultava a exceção original.
- **Diagnóstico:** adicionados `abortOnError: false` e logs de erro às chamadas `NestFactory.create` nos dois testes. A execução seguinte, CI #1052 (ID `46545724375`), revelou: `Nest can't resolve dependencies of the ProposalService ... argument at index [2]`. Após corrigir esse provider, a CI #1061 (ID `46546066021`) revelou o mesmo padrão em `PaymentService`; a inspeção também identificou o mesmo construtor em `ContractService`.
- **Causa raiz confirmada:** `ProposalService`, `PaymentService` e `ContractService` declaravam `NotificationService` com inicializador padrão (`notifications = new NotificationService(prisma)`). Isso misturava instanciação manual de um provider com a injeção de dependências do Nest e não entregava ao container um token de injeção válido no runtime compilado por SWC. Como os três serviços integram os providers de `AppModule`, qualquer teste que inicializasse o módulo inteiro falhava. Corrigir apenas o primeiro serviço expôs o próximo provider com o mesmo antipadrão.
- **Correção aplicada:**
  - substituir a instanciação manual pela injeção explícita `@Inject(NotificationService)` nos construtores de `ProposalService`, `PaymentService` e `ContractService`;
  - atualizar os três testes unitários de serviço para fornecer explicitamente uma instância real de `NotificationService`, construída com o Prisma mockado;
  - manter `abortOnError: false` e logs de erro nos testes de integração para que falhas futuras de bootstrap sejam reportadas pelo Vitest com a exceção original.
- **Arquivos afetados:** `apps/api/src/proposals/proposal.service.ts`, `apps/api/src/proposals/proposal.service.spec.ts`, `apps/api/src/payments/payment.service.ts`, `apps/api/src/payments/payment.service.spec.ts`, `apps/api/src/contracts/contract.service.ts`, `apps/api/src/contracts/contract.service.spec.ts`, `apps/api/src/auth/authentication-http.integration.spec.ts`, `apps/api/src/health/database-health.integration.spec.ts`.
- **Commits:** `8d123d266590eac8347e9ba4457570e9135808ce` (ProposalService), `90bde43e6189231d946ffebf129443c4de59eee7` (teste de propostas), `6bb9ba5022979e00c6c4116245241341c7608f29` (diagnóstico de bootstrap), `deaee9f2ed62d07a109d4c277f65682ab42df392` e `2a6ba826e67904d6f59ef61a5c4a6f5d78e20744` (injeção em pagamentos e contratos), `5afcab512eedc65105961b521c394977e0fecfe6` e `ad301ca33638f7fedfe3253943b9e8c5b7a235ea` (testes correspondentes).
- **Prevenção:** não instanciar manualmente providers Nest dentro de construtores de outros providers. Usar injeção pelo container e `@Inject(token)` quando for útil tornar o token explícito. Em testes que inicializam o Nest, propagar erros de bootstrap em vez de abortar o processo.
- **Estado da validação:** correção validada; CI #1073 (run ID `46547165869`) concluiu com sucesso no SHA `abf3c033d45c17f4a40f41d274845937aedaa218`, incluindo testes, build, Docker smoke test e E2E da PR #44.


---

## ERR-002 — E2E com seletor estrito para títulos repetidos de notificações

- **Data:** 2026-12-01
- **Contexto:** FEAT-007, PR #44, teste `e2e/service-requests.spec.ts`.
- **Evidência:** CI #1069 (run ID `46546399995`), etapa End-to-end tests. Todos os testes unitários, build e smoke test Docker passaram; um cenário E2E falhou em duas tentativas.
- **Sintoma:** Playwright lançou `strict mode violation`: `getByRole('heading', { name: 'Nova proposta recebida' })` encontrou dois elementos quando o cliente abriu a central após receber duas propostas distintas.
- **Causa raiz:** o cenário cria duas propostas sucessivas para a mesma solicitação (a primeira é retirada e a segunda enviada). Cada proposta gera uma notificação independente, como esperado. O teste assumia incorretamente que o título da notificação seria único na lista.
- **Correção aplicada:** trocar a expectativa de visibilidade de um único heading por `toHaveCount(2)`, validando explicitamente a existência dos dois registros antes de marcar todas como lidas.
- **Arquivo afetado:** `e2e/service-requests.spec.ts`.
- **Commit:** `320d42f8cf9359f87392072e21a3f310b0fcc202`.
- **Prevenção:** em listas que legitimamente podem conter registros com o mesmo título, validar quantidade/escopo do item e usar seletores dentro do card correspondente; não assumir unicidade do texto de apresentação. Manter seletores acessíveis e expectativas que expressem a cardinalidade esperada.
- **Estado da validação:** correção validada na CI #1073 (run ID `46547165869`), conclusão `success`, no SHA `abf3c033d45c17f4a40f41d274845937aedaa218`.



---

## ERR-003 — Falha na consulta de sessão confundida com usuário não autenticado

- **Data:** 2026-11-30
- **Contexto:** auditoria de telas e experiência inicial pública/privada; branch `feat/home-public-private-experience`.
- **Sintoma:** a consulta de `GET /api/v1/auth/me` falhava por indisponibilidade ou erro de rede e o frontend convertia a falha em `user = null`. As rotas protegidas interpretavam esse estado como logout e podiam redirecionar para login, embora a sessão não tivesse sido validada.
- **Causa raiz confirmada por inspeção:** `AuthProvider.refresh()` agrupava todas as exceções em um `catch` que definia `user` como `null`, sem distinguir resposta HTTP 401 (não autenticado) de falha de infraestrutura/API. O cliente de autenticação já trata 401 como ausência legítima de sessão e lança erro para outros status.
- **Correção implementada nesta branch:** manter o estado de sessão como pendente em falhas inesperadas, exibir mensagem global com ação de nova tentativa e só finalizar a resolução quando a consulta responder. A sessão não é invalidada nem substituída por um usuário deslogado.
- **Regressão:** adicionar cenário E2E que simule indisponibilidade da consulta de sessão e confirme que a home pública permanece acessível sem redirecionamento indevido; validar a recuperação após nova tentativa.
- **Prevenção:** nunca interpretar falha de transporte/servidor como resposta de autenticação negativa; somente o status 401 do endpoint de sessão representa ausência de sessão.
- **Estado:** implementação e cenário E2E adicionados; execução E2E/CI ainda pendente.

## ERR-004 — Estado vazio exibido antes da primeira consulta de solicitações

- **Data:** 2026-11-30
- **Contexto:** auditoria da rota `/requests`; branch `feat/home-public-private-experience`.
- **Sintoma:** a lista podia renderizar “Nenhuma solicitação encontrada” enquanto a primeira chamada ainda estava em andamento.
- **Causa raiz confirmada por inspeção:** `resultPage` começava como `null` e era usado como condição de vazio, sem um estado separado para o carregamento inicial e para falha de consulta.
- **Correção implementada nesta branch:** estado explícito de carregamento da lista e estado de erro separado; o vazio só é mostrado após resposta bem-sucedida sem itens.
- **Regressão:** estado de loading/error/empty separado no componente; E2E de jornada existente. Teste automatizado dedicado de atraso/erro da primeira consulta ainda precisa ser incluído.
- **Prevenção:** estados de loading, error e empty são mutuamente exclusivos; nunca derivar “vazio” de ausência de dados antes da primeira resposta.
- **Estado:** implementação adicionada; execução E2E/CI ainda pendente.

## ERR-005 — Falha no contador de notificações apresentada como zero

- **Data:** 2026-11-30
- **Contexto:** auditoria do componente global de notificações; branch `feat/home-public-private-experience`.
- **Sintoma:** erro na API do contador era convertido para `unreadCount = 0`, sugerindo ausência real de notificações não lidas.
- **Causa raiz confirmada por inspeção:** o `catch` do componente `NotificationBell` substituía falha de consulta por valor numérico zero.
- **Correção implementada nesta branch:** preservar o último valor conhecido e comunicar explicitamente que a contagem está indisponível; nova consulta ocorre em foco da janela ou evento de atualização.
- **Regressão:** testar falha e recuperação do contador em E2E ou teste de componente; execução pendente.
- **Prevenção:** não converter falha de serviço em valor de domínio válido; distinguir indisponibilidade de zero.
- **Estado:** implementação em revisão; execução E2E/CI ainda pendente.

---

## ERR-006 — Seletores E2E ambíguos após inclusão de estados acessíveis

- **Data:** 2026-12-01
- **Contexto:** FEAT-008, PR #47, CI run #1122 (ID `46553264821`), SHA `68305f47c3a17a2cd465b56cc8dab9aaa1be90c1`.
- **Sintoma:** a etapa E2E falhou inicialmente em dois cenários e, após a primeira correção, voltou a falhar em um terceiro ponto da mesma jornada. Formatação, lint, typecheck, testes unitários, build e validações Docker passaram nas execuções.
- **Causa raiz confirmada:** os testes usavam seletores globais por role sem delimitar o componente esperado. Em `e2e/auth.spec.ts`, `getByRole('alert')` encontrava o banner `.session-error-banner` e o alerta de navegação vazio `#__next-route-announcer__` criado pelo Next.js. Em `e2e/service-requests.spec.ts`, tanto a confirmação de publicação quanto a confirmação de cancelamento usavam `getByRole('status')`, que encontrava simultaneamente a mensagem `.requests-notice` e o status de carregamento da lista. A segunda asserção de status, referente ao cancelamento, permaneceu sem escopo após a primeira correção e foi revelada na execução seguinte. A implementação dos estados e o comportamento observado estavam corretos; a ambiguidade era exclusiva dos seletores dos testes.
- **Correção aplicada:** restringir as asserções ao elemento específico de cada componente: `.session-error-banner` para falha/recuperação de sessão e `.requests-notice` para confirmações de publicação e cancelamento. A segunda ocorrência foi corrigida no commit `c4adc75135fe6a2e9b96abdb34aff389ee432107`. Nenhum componente de produção, regra, fluxo, permissão ou expectativa funcional foi alterado.
- **Arquivos afetados:** `e2e/auth.spec.ts`, `e2e/service-requests.spec.ts`.
- **Commits de correção:** `091f203f9b265fb618c9af4243df848aaee767cb`, `06a05cf29531ba2eaf413b8d18474f953f55f597` e `c4adc75135fe6a2e9b96abdb34aff389ee432107`.
- **Prevenção:** quando uma página contém múltiplos elementos com o mesmo role acessível (inclusive elementos internos de frameworks), usar locators escopados ao componente ou texto/atributo estável que identifica o alvo, mantendo o role semântico e as mesmas expectativas de comportamento.
- **Atualização — 2026-12-01, CI #1132/#1133 (runs `46556533064` e `46556541150`):** após as correções anteriores, a suíte de pagamentos revelou a mesma classe de defeito em `e2e/payments.spec.ts`, na função `createRequest`, linha 92. O locator global `getByRole('status')` resolveu para dois elementos legítimos simultâneos: a confirmação `.requests-notice` ("Solicitação publicada...") e o status de carregamento da listagem ("Carregando solicitações..."). O Playwright encerrou a asserção com `strict mode violation`; a jornada de pagamento não chegou a iniciar. A inspeção do componente `ServiceRequestWorkspace` confirmou que ambos os elementos possuem `role="status"` e podem coexistir enquanto consultas da listagem estão em andamento. Não há evidência de falha na publicação da solicitação nem de regressão funcional nessa execução.
- **Correção adicional:** em `e2e/payments.spec.ts`, restringir a asserção da publicação a `.requests-notice`, mantendo o mesmo texto esperado ("Solicitação publicada"). A expectativa funcional não foi removida, reduzida ou alterada; apenas o alvo foi delimitado ao elemento que apresenta a confirmação. Commit: `ebfbdb78128aaa773ee27c7d5e44306ddcda98e1`.
- **Lição preventiva adicional:** a auditoria de seletores após mudanças em estados acessíveis deve abranger todas as suítes E2E, não apenas os arquivos inicialmente apontados pelo stack trace. Pesquisar globalmente por `getByRole('status')` e avaliar cada uso em páginas que renderizam status de loading em paralelo a feedbacks de sucesso/erro. O padrão recomendado é localizar o feedback específico mantendo a expectativa de conteúdo e resultado.
- **Estado da validação atualizado:** correção publicada na branch; CI do commit de correção ainda pendente. Os runs #1132/#1133 falharam no SHA anterior `b804293fca33f895a9e81a69d6290aa3d8d732f3`; não comprovam o resultado do commit corrigido.


## ERR-007 — Corrida de estado de sessão no primeiro acesso administrativo

- **Data:** 2026-12-01
- **Contexto:** PR #54, CI run #1174 (ID `46694239784`), branch `fix/e2e-occurrences-timeout`, SHA `699143f8d6ee8755e95602c08de131dea2ee4060`.
- **Sintoma:** a jornada E2E expirava após 300 segundos no primeiro login do SUPER_ADMIN, aguardando o campo `Senha temporária`. O checkpoint confirmou que a falha ocorria antes da criação de administradores e antes de qualquer etapa de ocorrência. A stack secundária de encerramento de BrowserContext não era a causa.
- **Causa raiz confirmada por inspeção do fluxo frontend:** `LoginForm` navegava imediatamente para `/auth/initial-password` usando somente o usuário retornado pela resposta de login, sem atualizar o estado compartilhado de `AuthProvider`. A rota pertence ao layout autenticado, que ainda podia ter `user=null` da consulta inicial anterior ao login; seu efeito redirecionava de volta para `/login`. A navegação e a montagem da página protegida competiam, desmontando o formulário antes do campo temporário ficar disponível. O teste esperava apenas a mudança transitória de pathname, e por isso ficava aguardando um campo que já não podia montar.
- **Correção implementada na branch `fix/e2e-occurrences-timeout`:**
  - após qualquer login bem-sucedido, aguardar `AuthProvider.refresh()` antes de depender da navegação protegida;
  - centralizar o destino no efeito do `LoginForm`, enviando usuários com `passwordChangeRequired` para `/auth/initial-password` e preservando os destinos existentes de CLIENT/PROVIDER e ADMIN/SUPER_ADMIN;
  - no E2E, aguardar a visibilidade efetiva do campo de senha temporária com timeout local de 15 segundos, em vez de considerar a alteração transitória de pathname como prova de que o formulário está pronto.
- **Arquivos afetados:** `apps/web/src/app/(public)/login/login-form.tsx`, `apps/web/src/app/(authenticated)/auth/initial-password/password-form.tsx`, `e2e/occurrences.spec.ts`.
- **Regressão:** a jornada E2E existente continua validando troca de senha obrigatória e primeiro acesso dos administradores; a espera explícita do campo faz a falha de montagem ser localizada rapidamente.
- **Prevenção:** qualquer login que conduza a uma rota protegida deve sincronizar o estado global de autenticação antes da navegação. Após operações que revogam a sessão (como troca da senha temporária), o contexto deve consultar novamente a sessão para não preservar um usuário obsoleto.
- **Validação:** pendente da CI da branch corretiva; não declarar resolvido até a jornada E2E completa passar.


- **Atualização — 2026-12-01, CI #1178 (run ID `46745740024`):** a correção anterior, que aguardava `AuthProvider.refresh()` depois do login, não resolveu o caso. O teste passou a falhar em 16,3 segundos dentro de `page.waitForFunction`, aguardando a rota `/auth/initial-password` ou um erro local do formulário. O job não publicou os artefatos Playwright: embora `trace: 'retain-on-failure'` estivesse configurado, não havia etapa `upload-artifact`, portanto não foi possível inspecionar o DOM e as requisições da execução #1178. A CI confirma que o bootstrap do SUPER_ADMIN foi concluído e que o servidor web/API iniciou; não confirma o status HTTP do login ou de `GET /auth/me`.
- **Diagnóstico de código confirmado:** o cliente `login()` já recebe do backend `{ user }`, mas o formulário descartava esse usuário e iniciava uma segunda chamada `GET /auth/me` para preencher o contexto. Essa segunda consulta era desnecessária para estabelecer uma sessão após login bem-sucedido. Além disso, `AuthProvider.refresh()` não finalizava `loading` no caminho de erro, deixando componentes consumidores em estado permanente de carregamento; chamadas concorrentes de refresh também podiam sobrescrever estado mais recente.
- **Correção implementada na branch `fix/e2e-occurrences-timeout`:** usar diretamente o usuário retornado pela resposta de login para estabelecer a sessão; invalidar consultas de sessão anteriores para que respostas obsoletas não sobrescrevam login/logout/refresh mais recentes; finalizar o estado de carregamento também em falhas de consulta, preservando o erro de sessão e permitindo nova tentativa. O fluxo de troca obrigatória de senha e os destinos por perfil permanecem inalterados.
- **Regressão adicionada:** cenário E2E que mantém `GET /api/auth/me` indisponível (503) e verifica que um login bem-sucedido ainda estabelece a sessão e permite acessar solicitações. A jornada de bootstrap também passa a falhar com mensagem explícita se o banner de erro de sessão aparecer, em vez de aguardar até o timeout genérico.
- **Diagnóstico futuro:** a CI agora publica `test-results/e2e/` e `playwright-report/` como artefato mesmo quando o E2E falha, permitindo inspecionar trace, snapshots DOM, console e rede conforme a orientação oficial do Playwright.
- **Estado:** correção e regressão publicadas na branch; CI ainda pendente. Não declarar resolvido até o novo cenário de regressão e a jornada completa de ocorrências passarem.


## ERR-008 — Sincronização de sessão após troca de senha temporária e teste de falha transitória

- **Data:** 2026-12-01
- **Evidência:** CI run #1230 (ID `46750044028`), commit `04e483091e350477680f8fc96549cd244cac5d49`. O cenário de regressão de login com `/api/auth/me` indisponível passou; a jornada administrativa voltou a falhar depois de a API aceitar a troca de senha (HTTP 200).
- **Causa funcional:** após a troca da senha inicial, o backend revoga a sessão temporária. O formulário chamava `refresh()`; a consulta seguinte a `/api/auth/me` retornava 401 e limpava o usuário do contexto. O layout autenticado reagia ao usuário nulo redirecionando para `/login` antes de o formulário concluir a navegação para `/login?passwordChanged=1`. A confirmação da troca era perdida e o E2E ficava aguardando a URL com query string.
- **Correção:** introduzir `clearSession()` no AuthProvider para invalidar consultas antigas e limpar o estado local sem consultar uma sessão que acabou de ser revogada. O formulário marca a troca como concluída antes de limpar o contexto. O layout deixa a rota de senha inicial concluir a transição; para acesso sem sessão e sem troca concluída, o próprio formulário redireciona para login.
- **Falha no teste de recuperação:** o teste fazia a primeira chamada `/api/auth/me` retornar 503 e as seguintes continuarem para o backend. Em React Strict Mode, a inicialização pode disparar mais de uma consulta; uma resposta 401 posterior podia legitimamente prevalecer sobre o 503 inicial. O teste foi ajustado para manter o endpoint em 503 até a interação explícita de “Tentar novamente”, e só então permitir a consulta real. Isso valida o comportamento pretendido sem depender da quantidade de chamadas de inicialização.
- **Flaky observado:** o teste de menu de conta falhou na primeira tentativa ao não abrir o popover, mas passou no retry. Não foi agrupado com a causa funcional acima; deve continuar monitorado e só receber alteração se houver evidência reproduzível.
- **Escopo:** não altera autenticação no backend, revogação de sessões, permissões, papéis ou destinos por perfil. Não reduz asserções da jornada.
- **Validação:** pendente de nova CI. A correção só será considerada concluída após a jornada de primeiro acesso e a suíte E2E completa passarem.
