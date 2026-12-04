# FEAT-007 — Notificações internas

- **Estado:** DONE — integrada à `main` pela PR #44; CI #1073 aprovada.
- **Data:** 2026-11-30
- **Requisitos/regras:** seção 8 de [Requisitos Funcionais](../02-functional-requirements.md); seção 14 para detalhamento técnico.
- **Dependências:** FEAT-003 (identidade, sessão e autorização); FEAT-004 (propostas); FEAT-005 (pagamentos e execução); PostgreSQL/Prisma; worker BullMQ/Redis.
- **Branch:** `feat/FEAT-007-internal-notifications`
- **Base:** `main` no SHA `946efe0f5514b52799f6cb4059c080c17823337d`.

## Objetivo e escopo

Implementar notificações internas persistentes para manter cada usuário informado sobre eventos relevantes do marketplace, com isolamento por destinatário, central de notificações, contador de não lidas, leitura individual/em massa, navegação contextual autorizada e retenção automática de 90 dias.

## Eventos incluídos nesta entrega

- Nova proposta recebida: notificar o CLIENT proprietário da solicitação.
- Proposta aceita ou recusada: notificar o PROVIDER autor da proposta.
- Pagamento confirmado ou com falha: notificar os participantes da contratação conforme o papel e o evento, sem expor informações financeiras de outro usuário.
- Serviço marcado como concluído: notificar o CLIENT da contratação.
- Prazo do pagamento final vencido: notificar o CLIENT responsável pelo pagamento.

Eventos de ocorrências, decisões administrativas e reembolsos serão conectados quando os respectivos módulos forem implementados, sem simular eventos de domínios ainda inexistentes.

## Requisitos funcionais

- Persistir título, mensagem, destinatário, tipo de evento, referência contextual, instante de criação, leitura e expiração.
- Listar somente notificações do usuário autenticado, das mais recentes para as mais antigas, com paginação.
- Consultar contador de não lidas.
- Marcar uma notificação como lida e marcar todas as notificações próprias como lidas.
- Validar no backend o destinatário e a autorização ao navegar para o recurso relacionado.
- Excluir automaticamente notificações após 90 dias, independentemente da leitura.
- Não excluir ou alterar recursos de negócio relacionados.
- Não enviar e-mail, SMS ou push nesta Feature.

## Decisões técnicas de implementação

- PostgreSQL é a fonte de verdade; a criação da notificação deverá ser atômica com a transição de negócio que a originou, sempre que ambas ocorrerem no mesmo fluxo/transação.
- A API NestJS aplica sessão, papel e isolamento por destinatário; o BFF Next.js mantém allowlist explícita.
- O processamento de retenção reutiliza o worker BullMQ existente, com operação idempotente.
- Referências contextuais armazenam tipo e ID do recurso, sem payload sensível desnecessário.
- A interface não confiará em URLs arbitrárias persistidas; destinos serão resolvidos por tipo de evento e identificador, com autorização na API.

## Critérios de aceite

- [x] Migration e modelo Notification com índices e integridade apropriados.
- [x] API autenticada para listagem paginada, contador, leitura individual e leitura em massa.
- [x] Isolamento: consultas e mutações filtram pelo destinatário autenticado; IDs alheios retornam 404.
- [x] Eventos dos módulos existentes criam notificações transacionalmente com chave idempotente.
- [x] Central web acessível para usuários autenticados, com contador, leitura individual e em massa.
- [x] Navegação contextual é resolvida no backend após validar propriedade/participação no recurso.
- [x] Worker remove registros com 90 dias ou mais, sem afetar recursos relacionados.
- [x] Testes unitários, integração PostgreSQL, regressão e E2E cobertos na CI #1073.
- [x] Documentação de API, arquitetura, modelo, worker e implementação atualizada.
- [x] CI #1073 verde no SHA final da PR #44; PR revisada e integrada.

## Cenários de validação integrada

| Cenário | Tipo | Resultado |
|---|---|---|
| Cliente recebe notificação ao receber proposta | Integração + E2E | Aprovado na CI #1073 |
| Prestador recebe notificação de aceite/recusa | Integração + E2E | Aprovado na CI #1073 |
| Participantes recebem notificações de eventos de pagamento relevantes | Integração + E2E | Aprovado na CI #1073 |
| Cliente recebe notificação de serviço concluído | Integração + E2E | Aprovado na CI #1073 |
| Notificação de prazo final vencido | Integração + worker | Aprovado na CI #1073 |
| Usuário não consulta nem marca notificação alheia | Integração/API | Aprovado na CI #1073 |
| Marcar individual e em massa atualiza contador | Integração + E2E | Aprovado na CI #1073 |
| Navegação contextual não concede acesso indevido | API + E2E | Aprovado na CI #1073 |
| Retenção remove notificações vencidas e preserva recursos de negócio | PostgreSQL + worker | Aprovado na CI #1073 |
| Reexecução de job de retenção não causa efeitos duplicados | Unitário + integração | Aprovado na CI #1073 |

## Verificações e evidências

- PR #44: https://github.com/CampiteliRafael/ponte-servicos/pull/44 — merged em 2026-11-30; merge commit `20135b2a18a6456600661f870e3acb5eb004e3a4`.
- CI #1073: run ID `46547165869`, conclusão `success`, SHA `abf3c033d45c17f4a40f41d274845937aedaa218`; incluiu migrations, Prisma, Prettier, ESLint, typecheck, testes, build, Docker smoke test e E2E.
- Execução local pelo assistente nesta auditoria: não realizada.
- Limitações: eventos de ocorrências/reembolsos dependem da implementação futura desses domínios; nenhum evento artificial será emitido para esses fluxos nesta entrega. Não há envio de e-mail, SMS ou push.
