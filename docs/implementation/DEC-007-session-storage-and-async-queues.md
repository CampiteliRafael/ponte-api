# DEC-007 — Armazenamento de sessões e filas assíncronas

- **Estado:** DONE (decisão documental)
- **Data:** 2026-11-28
- **Requisitos relacionados:** autenticação, gerenciamento de sessão, processamento assíncrono, operação e segurança
- **Dependências:** ADR-0008; ADR-0009; decisões de PostgreSQL e Prisma

## Objetivo

Registrar a definição do armazenamento das sessões de autenticação e da tecnologia de filas para processamento assíncrono.

## Decisões aprovadas

### Sessões de autenticação
- Os registros de sessão serão persistidos no PostgreSQL.
- O NestJS será responsável por validar, criar e encerrar sessões.
- O acesso à persistência será integrado ao Prisma.
- Redis não será utilizado como armazenamento das sessões.
- As sessões expiram após 30 minutos de inatividade e possuem duração máxima absoluta de 24 horas desde sua criação.
- A atividade válida renova somente o prazo de inatividade, sem estender o limite absoluto.
- A proteção CSRF segue a estratégia aprovada no ADR-0010: token associado à sessão e validação de Origin no backend.

### Filas e processamento assíncrono
- BullMQ será utilizado para gerenciar filas e workers.
- Redis será a infraestrutura do BullMQ.
- Redis será incluído no Docker Compose quando a infraestrutura da aplicação for criada.
- PostgreSQL continuará sendo a fonte de verdade para dados e estados de negócio. A fila não substituirá a persistência transacional.
- Casos de uso, payloads, políticas de retry, retenção, monitoramento e topologia dos workers serão detalhados antes ou durante a implementação, conforme os requisitos de cada tarefa.

## Validação documental

- [x] Escolha do PostgreSQL para persistência de sessões aprovada.
- [x] Escolha do BullMQ + Redis para filas aprovada.
- [x] ADR-0009 criado e indexado.
- [x] Arquitetura, segurança, ambiente, testes e README revisados.
- [ ] Implementação do armazenamento de sessões — ainda não iniciada.
- [ ] Implementação de filas e workers — ainda não iniciada.
- [ ] Testes automatizados — ainda não aplicáveis, pois não há código implementado.

## Limitações

Este registro documenta decisões arquiteturais. Não representa serviços instalados, infraestrutura configurada, sessões implementadas, jobs executáveis ou testes realizados.
