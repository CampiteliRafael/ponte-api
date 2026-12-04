# Arquitetura da Aplicação

> Status: arquitetura lógica aprovada como monólito modular. TypeScript, Next.js, NestJS, PostgreSQL, Prisma ORM/Prisma Migrate, persistência de sessões no PostgreSQL e BullMQ com Redis para filas foram aprovados. A base local PostgreSQL está validada; a integração inicial do Prisma 7.10.1 na API foi concluída e validada em nível de schema, geração, lifecycle unitário e qualidade. A TASK-007 adicionou o endpoint técnico de verificação PostgreSQL e o teste HTTP de integração; a execução real contra o banco dedicado ainda está pendente.

## 1. Objetivo e princípios

A arquitetura deve sustentar a jornada completa de solicitação, proposta, contratação, execução e pagamento, com separação clara de responsabilidades e complexidade proporcional ao desafio.

Princípios:
- Preferir uma aplicação coesa e simples, evitando microserviços prematuros.
- Manter regras de negócio independentes de frameworks, banco de dados e gateway.
- Centralizar autenticação, autorização e validação no backend.
- Manter persistência própria para todos os dados de negócio e histórico financeiro.
- Tratar integrações externas como dependências instáveis, isoladas por adaptadores.
- Garantir rastreabilidade, testes automatizados e documentação atualizada.
- Nunca considerar uma resposta simulada do Staging como recebimento financeiro real.

## 2. Estilo arquitetural adotado

O estilo arquitetural aprovado é um **monólito modular**, com fronteiras internas explícitas por domínio. Essa escolha reduz custo operacional e facilita a entrega, sem impedir uma extração futura de módulos caso exista necessidade comprovada. A API será uma aplicação NestJS organizada por módulos de domínio; a aplicação web Next.js permanecerá como aplicação separada no mesmo monorepo, comunicando-se com a API por contratos HTTP.

A aplicação será organizada conceitualmente em:
- **Apresentação:** interface web e componentes visuais.
- **API:** autenticação, autorização, validação, casos de uso e composição das respostas.
- **Domínio:** entidades, regras, políticas e transições de estado.
- **Aplicação:** orquestração dos casos de uso e transações.
- **Infraestrutura:** PostgreSQL, Redis, gateway externo, e-mail e serviços técnicos.
- **Processamento assíncrono:** BullMQ coordena filas e workers usando Redis; os casos de uso assíncronos serão definidos conforme os requisitos.

A separação física em aplicações ou processos dependerá da stack escolhida. Não criar serviços independentes apenas para reproduzir uma arquitetura distribuída.

## 3. Módulos de domínio

| Módulo | Responsabilidade |
|---|---|
| Identidade e acesso | Cadastro, autenticação, sessão, papéis e permissões |
| Perfis | Dados e configurações de clientes e prestadores |
| Solicitações | Publicação, edição, consulta e ciclo de vida das solicitações |
| Propostas | Envio, análise, aceite e cancelamento de propostas |
| Contratações | Formação do vínculo, execução, prazos e estados |
| Pagamentos | Etapas INITIAL/FINAL, tentativas, histórico e reconciliação interna |
| Gateway | Comunicação HTTP com o Juntos Se Faz Staging e tradução de respostas |
| Ocorrências | Manifestações, mensagens, análise e decisões administrativas |
| Notificações | Notificações internas, leitura, retenção e exclusão |
| Administração | Gestão de usuários, moderação, análise e auditoria |
| Auditoria | Registro de ações relevantes sem dados secretos |

Módulos devem expor operações explícitas e evitar acesso direto às estruturas internas de outros módulos.

## 4. Diagrama lógico

```mermaid
flowchart TB
  Browser[Interface Web - Next.js] --> API[API - NestJS]
  API --> Auth[Identidade e Permissões]
  Auth --> DB[(PostgreSQL - sessões e dados)]
  API --> Modules[Módulos de Domínio]
  Modules --> DB
  Modules --> GatewayAdapter[Adaptador Juntos Se Faz]
  GatewayAdapter --> Staging[Juntos Se Faz Gateway - Staging]
  API --> Queue[BullMQ]
  Queue <--> Redis[(Redis)]
  Queue --> Worker[Worker NestJS]
  Worker --> DB
  Modules --> Audit[Auditoria]
```

O diagrama representa responsabilidades lógicas, não uma topologia de implantação já implementada.

## 5. Fronteiras e dependências

- O navegador acessa a camada web Next.js na mesma origem; o Next.js atua como BFF/Proxy e encaminha requisições à API NestJS por comunicação servidor-servidor, conforme ADR-0011. A API NestJS será privada na rede interna no MVP, e a comunicação interna exigirá credencial compartilhada configurada em variável de ambiente.
- O BFF limita-se ao encaminhamento HTTP e adaptações necessárias à fronteira web; não duplica regras de negócio nem substitui autenticação, validação de sessão ou autorização no NestJS.
- O Next.js é responsável pela experiência web; o NestJS é responsável pela API e pelas regras executadas no servidor.
- A API valida identidade, permissões e dados antes de executar casos de uso.
- Casos de uso dependem de contratos/interfaces, não de SDKs ou detalhes do gateway.
- O adaptador do gateway converte o contrato interno para o formato externo e normaliza respostas.
- A credencial `JUNTOS_SE_FAZ_API_TOKEN` existe somente no backend.
- O PostgreSQL da aplicação é a fonte persistente do histórico, inclusive porque o Staging não persiste pagamentos.
- Os registros de sessão serão persistidos no PostgreSQL; o NestJS valida e gerencia as sessões, com acesso à persistência integrado ao Prisma. A sessão expira após 30 minutos de inatividade e possui duração máxima absoluta de 24 horas desde sua criação; atividade válida renova o prazo de inatividade, sem estender o limite absoluto.
- Para proteção CSRF, o NestJS emitirá e validará um token associado à sessão. O token permanecerá válido durante a sessão; uma nova sessão receberá outro token e logout ou revogação invalidará o anterior. O Next.js obterá o token por mecanismo disponibilizado pela API e o encaminhará em cabeçalho próprio nas requisições mutáveis. POST, PUT, PATCH e DELETE exigirão token válido e `Origin` correspondente a uma allowlist explícita por ambiente, sem curingas. Requisições mutáveis sem `Origin` serão rejeitadas, sem fallback para `Referer`. O navegador acessará o Next.js na mesma origem; CORS será configurado conforme a topologia efetiva, sem liberar acesso público direto à API NestJS.
- BullMQ utilizará Redis para coordenar filas e workers. Redis não armazenará sessões nem substituirá o PostgreSQL como fonte de verdade dos dados e estados de negócio.
- Jobs deverão tolerar repetição e falhas. Resultados relevantes ao negócio devem ser persistidos no PostgreSQL; publicação e gravação devem ser coordenadas para evitar inconsistências.
- O Prisma 7.10.1 está configurado na API com o generator `prisma-client`, saída em `apps/api/src/generated/prisma` e adapter PostgreSQL `@prisma/adapter-pg`. A validação do schema e a geração do cliente foram executadas com sucesso em 2026-11-28. A conectividade real com PostgreSQL permanece para a TASK-007.
- O Prisma Migrate será utilizado para versionar alterações do schema e aplicar migrações de forma controlada. Migrações deverão ser revisadas e testadas; não substituirão o planejamento de constraints e transações.
- A camada de domínio/aplicação não deve depender diretamente de detalhes do Prisma. A integração ficará concentrada na infraestrutura/repositórios ou adaptadores definidos durante a implementação.
- Nenhum módulo deve alterar diretamente tabelas ou estado interno de outro módulo sem uma operação de domínio definida.

## 6. Fluxo de pagamento

1. O caso de uso valida a contratação e calcula a etapa de pagamento.
2. A aplicação registra uma tentativa local antes da chamada externa.
3. O adaptador envia a requisição autenticada ao Staging.
4. A resposta é validada, sanitizada e armazenada como evidência técnica.
5. O resultado permanece marcado como simulado quando a resposta indicar `environment: "staging"` e `simulated: true`.
6. As regras de transição do domínio são aplicadas e testadas pela própria aplicação.
7. A interface apresenta claramente o estado demonstrativo.

O Staging não é fonte de reconciliação financeira real. Não implementar um fluxo que apresente pagamento real concluído com base em aprovação simulada.

## 7. Segurança arquitetural

- Autenticação e autorização obrigatórias no servidor.
- Cadastro e login utilizam e-mail e senha; senhas serão armazenadas somente por hash seguro.
- A sessão será identificada por cookie com atributos HttpOnly, Secure e SameSite.
- O Next.js implementará as interfaces de autenticação; o NestJS autentica credenciais, valida sessões e aplica autorização em cada operação protegida.
- Para requisições que alteram estado, o NestJS validará token CSRF associado à sessão e a origem HTTP contra uma lista permitida.
- A interface não é fonte de autoridade para papéis ou permissões.
- Princípio do menor privilégio para cada papel.
- Validação de entrada nas fronteiras da API.
- Segredos exclusivamente em variáveis de ambiente ou mecanismo seguro equivalente.
- Proteção contra acesso indevido a recursos de outros usuários.
- Sanitização de logs e mensagens de erro.
- Operações críticas e financeiras idempotentes.
- Auditoria para decisões administrativas e alterações críticas.
- Testes de autorização, isolamento entre usuários e rejeição de requisições CSRF inválidas.

## 8. Tecnologias aprovadas e decisões pendentes

### 8.0. Admissão global Argon2id (TASK-012 integrada)

A implementação integrada utiliza locks consultivos de sessão do PostgreSQL como semáforo compartilhado entre instâncias: quatro slots globais de execução, oito slots globais de espera e prazo máximo de dois segundos. A operação de verificação mantém a conexão/lock durante o Argon2id e libera em `finally`; a desconexão libera locks automaticamente. A CI da main #46307471756 passou; o teste de concorrência real entre instâncias e o teste de carga permanecem pendentes. Consulte ADR-0017.

### 8.1. Aprovadas

- **Estilo arquitetural:** monólito modular, conforme ADR-0002.
- **Linguagem compartilhada:** TypeScript no frontend e no backend.
- **Frontend web:** Next.js, baseado em React.
- **Backend/API:** NestJS, sobre Node.js e TypeScript.
- **Banco de dados:** PostgreSQL.
- **ORM e migrações:** Prisma ORM e Prisma Migrate.
- **Filas:** BullMQ com Redis.
- **Sessões:** persistência no PostgreSQL.
- **Proteção CSRF:** token associado à sessão, combinado com validação de Origin.

### 8.2. Organização do repositório aprovada

- Monorepo com **pnpm workspaces**.
- Aplicação web em `apps/web` (Next.js).
- API em `apps/api` (NestJS).
- `packages/shared` é opcional e só deverá ser criado quando houver contratos, schemas ou utilitários realmente compartilhados.
- Frontend e backend permanecem aplicações independentes, com responsabilidades e configurações próprias, coordenadas pelo workspace.

### 8.3. Pendentes

As decisões abaixo permanecem para a implementação e não devem ser presumidas:
- Escolha entre Route Handlers e rewrites no BFF, URL interna concreta da API, topologia de rede, configuração de proxy confiável/identificação de IP e CORS conforme os ambientes.
- Endpoint de obtenção do token CSRF, nome do cabeçalho próprio e allowlist concreta de Origins por ambiente.
- Detalhes técnicos para revogação imediata transacional, endpoint para encerrar outras sessões, rotação/anti-reuso do identificador e limpeza de sessões expiradas ou revogadas.
- Medição do custo operacional do baseline Argon2id (implementação validada na TASK-009/CI #116), controles de admissão/concorrência do login e mecanismo local restrito para disponibilizar links de verificação e recuperação; limites específicos contra abuso desses fluxos.
- Valores numéricos da progressão de bloqueios temporários de autenticação, distintos dos limiares de alerta já aprovados.
- Topologia de execução dos workers, políticas de retry/backoff, retenção de jobs, monitoramento e eventual uso de outbox.
- Estratégia de hospedagem e deploy, ferramentas de testes unitários/integração/E2E e versões específicas das dependências.
- Contratos, DTOs e rotas definitivas da API, que serão registrados a partir da implementação real.

Cada decisão técnica relevante será registrada em `docs/adr/` com contexto, alternativas, decisão, consequências e estado.

## 9. Critérios para revisar a arquitetura

Revisar este documento quando uma mudança:
- Introduzir novo módulo ou integração externa.
- Alterar limites de responsabilidade entre módulos.
- Modificar persistência, autenticação ou autorização.
- Introduzir processamento assíncrono ou comunicação entre processos.
- Afetar consistência de pagamentos, idempotência ou auditoria.

A arquitetura deve refletir o código existente. Propostas futuras devem estar identificadas como propostas.

## 9.1. Módulos do marketplace (FEAT-004)

- `ServiceRequestService` é responsável pela publicação, descoberta, autorização por papel/propriedade, cancelamento e expiração.
- `ProposalService` controla envio, edição versionada, retirada, recusa e aceite das propostas.
- A aceitação bloqueia a solicitação e realiza as transições de proposta/solicitação e a criação do contrato em uma única transação PostgreSQL.
- O worker recorrente existente executa a expiração de solicitações; as propostas PENDING associadas são encerradas na mesma transação. Listagens e ações também reconciliam registros vencidos.
- O Next.js expõe somente as rotas do BFF allowlist; o NestJS permanece responsável pela validação, sessão, CSRF, autorização e regras de domínio.
- Anexos opcionais usam armazenamento BYTEA no PostgreSQL, com limites rígidos, validação de assinatura e download autenticado; não há URLs públicas ou dependência de bucket externo no MVP.

## 10. Decisões complementares aprovadas em 2026-11-28

- O navegador acessa somente o Next.js; o BFF encaminha chamadas server-to-server ao NestJS.
- A API NestJS permanece privada na rede interna no MVP. A comunicação interna utiliza credencial compartilhada em variáveis de ambiente, não exposta ao navegador.
- O BFF encaminha somente os elementos necessários: cookie de sessão, resposta `Set-Cookie`, `Origin` original e cabeçalho CSRF. Não confia em cabeçalhos de identidade fornecidos pelo navegador.
- Timeout padrão Next.js → NestJS: 15 segundos. Limite geral do corpo: 1 MB; uploads de anexos terão política própria definida na implementação.
- O NestJS aplica validação definitiva, autenticação, autorização, CSRF e regras de negócio. A validação antecipada no Next.js não substitui a do backend.
- Cookie: `HttpOnly`, `SameSite=Lax`, `Path=/`, sem `Domain`; `Secure` em produção/HTTPS e desativado apenas no HTTP local.
- A allowlist de `Origin` é explícita por ambiente. Requisições mutáveis sem `Origin` válido são rejeitadas, sem fallback para `Referer`.
- API REST/JSON versionada em `/api/v1`, com contrato documentado em Swagger/OpenAPI.
- Rate limiting geral inicial: 100 requisições/minuto/IP; paginação padrão de 20 e máximo de 100 registros por página.

Estes parâmetros registram decisões aprovadas, não implementação concluída. Permanecem para implementação os detalhes de Route Handlers versus rewrites, configuração concreta da rede/proxy confiável, CORS conforme a topologia, limites específicos de anexos, medição de custo e controles de admissão/concorrência do Argon2id, além dos demais itens operacionais não decididos.

## 9.2. Contratação, execução e pagamentos (FEAT-005)

- ContractService lista contratações por participante e permite que somente o prestador da contratação marque como concluído um serviço IN_PROGRESS.
- PaymentService controla uma etapa INITIAL e uma FINAL por contratação, tentativas separadas, autorização por cliente, prazos e transições de estado.
- PaymentGatewayService encapsula a API externa; token Bearer e URL do gateway são configurados exclusivamente no backend. O navegador nunca chama o gateway diretamente.
- O aceite cria Payment INITIAL na mesma transação do contrato. A aprovação Staging validada e explicitamente simulada move o contrato para IN_PROGRESS.
- A conclusão pelo prestador cria Payment FINAL com vencimento em 24 horas. A aprovação simulada final move a contratação para PAID.
- O worker recorrente existente processa expiração do INITIAL e lembrete do FINAL. O cancelamento externo só é registrado depois de resposta Staging válida; falha de integração mantém o estado local pendente para nova execução.
- O painel /contracts apresenta estado, método e histórico de tentativas. A UI informa que o Staging é simulado e não movimenta dinheiro.
- A aplicação persiste o histórico no PostgreSQL porque o Staging não persiste recursos. Não há webhook confiável ou processamento real de liquidação implementado.


## 10. Notificações internas (FEAT-007)

O módulo de notificações mantém registros persistentes no PostgreSQL. Os módulos de propostas, pagamentos e contratações chamam o serviço de notificações dentro da mesma transação que efetiva a mudança de negócio, evitando notificação sem evento confirmado. A chave `eventKey` única torna a criação idempotente.

O módulo expõe operações de listagem paginada, contador de não lidas, leitura individual e leitura em massa. A autorização é sempre derivada da sessão autenticada; o serviço resolve o destino contextual verificando a propriedade/participação no recurso. O navegador não recebe nem controla URLs arbitrárias.

O worker recorrente existente também exclui notificações cujo prazo de retenção de 90 dias venceu. A limpeza não altera solicitações, propostas, contratações, pagamentos ou auditorias. Eventos de ocorrências e reembolsos serão conectados quando esses domínios forem implementados.
