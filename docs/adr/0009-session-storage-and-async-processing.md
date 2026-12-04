# ADR-0009 — Persistência de sessões e processamento assíncrono

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

A estratégia de autenticação já utiliza sessões mantidas pelo servidor, mas ainda precisava definir onde persistir essas sessões. A aplicação também prevê tarefas que podem ser executadas fora do ciclo de uma requisição HTTP, sem que a fila se torne fonte de verdade dos dados de negócio.

As escolhas devem manter a infraestrutura proporcional ao desafio e separar persistência transacional de coordenação de tarefas assíncronas.

## Alternativas consideradas

### Armazenamento de sessões
- PostgreSQL: persistência junto à infraestrutura de dados já aprovada, sem introduzir outro serviço para essa finalidade.
- Redis: armazenamento rápido, mas adicionaria uma segunda opção de persistência de sessão.
- Solução híbrida: manter sessões em PostgreSQL e Redis.

### Filas
- BullMQ com Redis: integração direta com o ecossistema Node.js/NestJS e suporte a filas, workers, tentativas e agendamento.
- RabbitMQ: broker independente, com infraestrutura e operação próprias.
- Fila própria em PostgreSQL: reduz serviços, mas exigiria implementar mecanismos que uma solução especializada já oferece.

## Decisão

1. **Sessões:** armazenar os registros de sessão no PostgreSQL, sob responsabilidade do NestJS e com acesso à persistência integrado ao Prisma. Redis não será utilizado como armazenamento de sessão. As sessões expiram após 30 minutos de inatividade e têm duração máxima absoluta de 24 horas desde a criação. A atividade válida pode renovar o prazo de inatividade, mas nunca estende o limite absoluto.
2. **Processamento assíncrono:** adotar BullMQ com Redis para filas e execução de tarefas em workers.
3. **Responsabilidades:** PostgreSQL permanece como fonte persistente e autoritativa dos dados de negócio e das sessões. Redis/BullMQ coordena a entrega e execução de trabalhos assíncronos; não substitui o banco nem define estados de negócio.
4. **Infraestrutura local:** incluir Redis no Docker Compose quando o esqueleto da aplicação e a infraestrutura forem criados.
5. **Escopo dos trabalhos:** cada caso de uso assíncrono será definido quando seus requisitos forem detalhados. Esta decisão não autoriza alterar regras de negócio nem define, por si só, quais eventos ou transições serão processados por fila.

## Consequências

### Benefícios
- As sessões persistem no banco já aprovado e não exigem Redis para autenticação.
- BullMQ fornece uma estrutura dedicada para tarefas assíncronas e workers.
- As responsabilidades de persistência de negócio e coordenação de tarefas ficam separadas.
- A solução permanece em um monólito modular, sem exigir microserviços.

### Cuidados e decisões para a implementação
- Definir o modelo físico, revogação e limpeza de sessões. A política de expiração (30 minutos de inatividade e máximo absoluto de 24 horas) está aprovada.
- A estratégia CSRF foi definida no ADR-0010: token associado à sessão e validação de Origin. Permanecem pendentes os detalhes de transporte do token, política para requisições sem Origin e configuração final de cookies/CORS.
- Configurar Redis com controles de acesso e política de persistência/recuperação compatível com o ambiente.
- Projetar jobs para suportar repetição, falhas, concorrência e idempotência; não presumir execução exatamente uma vez.
- Persistir no PostgreSQL os resultados e estados de negócio relevantes. A existência ou conclusão de um job não equivale à confirmação de uma operação de negócio ou pagamento.
- Evitar inconsistência entre gravações no PostgreSQL e publicação no Redis; avaliar padrão de outbox quando um fluxo exigir garantia transacional entre persistência e enfileiramento.
- Definir topologia, quantidade de workers, políticas de retry/backoff, retenção de jobs, monitoramento e limites durante a implementação.
- Não colocar tokens, segredos ou dados pessoais desnecessários nos payloads das filas.

## Revisão

Revisar esta decisão se requisitos observados de volume, disponibilidade, operação ou segurança demonstrarem que PostgreSQL para sessões ou BullMQ/Redis para filas não atendem adequadamente à aplicação.
