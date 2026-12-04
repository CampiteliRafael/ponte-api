# DEC-005 — Organização do repositório e gerenciador de pacotes

- **Estado:** DONE (decisão documental registrada; workspace não configurado)
- **Data:** 2026-11-28
- **Tipo:** Decisão técnica
- **Dependências:** TypeScript, Next.js e NestJS aprovados

## Objetivo

Definir a organização do repositório e o gerenciador de pacotes para coordenar as aplicações web e API.

## Decisão aprovada

- Monorepo com pnpm workspaces.
- Frontend Next.js em `apps/web`.
- Backend NestJS em `apps/api`.
- `packages/shared` opcional, criado somente se existir código realmente compartilhado e com consumidores concretos.
- Aplicações mantêm limites, manifests e configurações próprios; workspace coordena dependências e scripts.

## Justificativa

Um único repositório facilita mudanças coordenadas entre frontend e backend, centraliza lockfile e scripts e permite compartilhar contratos selecionados. A separação por aplicação preserva as responsabilidades de Next.js e NestJS. Evitar um pacote compartilhado prematuro reduz acoplamento e complexidade.

## Arquivos atualizados

- README.md
- docs/04-architecture.md
- docs/09-environment-and-operations.md
- docs/adr/README.md
- docs/implementation/README.md
- docs/adr/0007-pnpm-workspaces-monorepo.md (criado)

## Validação realizada

- [x] Diretrizes atuais, README e documentos relacionados consultados antes da alteração.
- [x] Estado atual do repositório inspecionado; não foram encontrados manifests ou código de aplicação na raiz consultada.
- [x] Estrutura e gerenciador aprovados explicitamente.
- [x] Arquivos relidos após a gravação e conteúdo principal conferido no GitHub.
- [ ] pnpm workspace configurado e dependências instaladas (não realizado).
- [ ] Aplicações web e API inicializadas/buildadas (não realizado).

## Pendências

- Definir versão do Node.js e do pnpm.
- Criar manifests raiz e de cada aplicação, workspace yaml e lockfile.
- Definir scripts comuns e específicos.
- Configurar CI para instalação determinística e validação das aplicações.
- Decidir se e quando um pacote compartilhado será necessário.

## Limitações

Este registro comprova somente a aprovação e documentação da organização do repositório. Nenhum workspace, manifest, lockfile ou aplicação foi criado nesta etapa.
