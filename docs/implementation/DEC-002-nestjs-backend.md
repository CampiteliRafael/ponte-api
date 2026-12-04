# DEC-002 — Definição do framework do backend

- **Estado:** DONE (decisão documental registrada; implementação não iniciada)
- **Data:** 2026-11-28
- **Tipo:** Decisão técnica
- **Dependências:** ADR-0003 — TypeScript e Next.js

## Objetivo

Registrar a escolha do framework que será utilizado para implementar a API/backend do projeto.

## Decisão aprovada

- Backend/API: NestJS.
- Linguagem: TypeScript.
- Frontend web permanece em Next.js.
- O NestJS concentrará endpoints HTTP, autenticação/autorização no servidor, validação, casos de uso, regras de negócio e integrações de infraestrutura.
- Next.js e NestJS terão responsabilidades distintas; a forma exata de comunicação e eventual BFF/proxy permanece pendente.

## Justificativa

O NestJS oferece estrutura modular, injeção de dependências e convenções adequadas à quantidade de domínios do produto. Foi escolhido em vez de Express e Fastify para reduzir a necessidade de definir manualmente padrões estruturais transversais.

## Arquivos atualizados

- README.md
- docs/04-architecture.md
- docs/adr/README.md
- docs/adr/0004-nestjs-backend.md (criado)

## Validação realizada

- [x] Diretrizes docs/11-development-guidelines.md consultadas na versão atual do GitHub.
- [x] README.md consultado.
- [x] Arquitetura, índice de ADRs e ADR-0003 consultados.
- [x] Decisão aprovada explicitamente pelo responsável pelo projeto.
- [ ] Releitura dos arquivos alterados após gravação no GitHub.
- [ ] Implementação e validação executável do backend (não aplicável nesta etapa documental).

## Pendências

- Definir banco de dados.
- Definir ORM e estratégia de migrações.
- Definir gerenciador de pacotes e estrutura do repositório.
- Definir autenticação, sessão e autorização detalhadas.
- Definir comunicação Next.js ↔ NestJS.
- Definir testes, infraestrutura e execução local.

## Limitações

Este registro comprova somente a decisão de tecnologia e sua documentação. Nenhum código NestJS foi criado, instalado, executado ou testado nesta etapa.