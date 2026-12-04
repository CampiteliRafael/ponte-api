# FEAT-004 — Solicitações, propostas e aceite inicial

- **Estado:** DONE — integrada à `main`; validação integrada confirmada na CI #1073.
- **Data:** 2026-11-30
- **Requisitos:** RF-001 a RF-018, RF-007 a RF-012, RF-019, RF-020 e RF-021; seções 1 e 2 de [Requisitos Funcionais](../02-functional-requirements.md)
- **Dependências:** FEAT-002 (PostgreSQL/Prisma); FEAT-003 (sessões, autenticação e proteção CSRF)
- **Branch:** `feat/FEAT-004-service-requests-and-proposals`

## Objetivo

Entregar a jornada central do marketplace do Ponte: cliente publica solicitação, prestadores enviam propostas, cliente decide e o aceite gera uma contratação aguardando o pagamento inicial. O escopo se limita ao que conecta essas etapas, sem antecipar pagamentos, execução, ocorrências ou módulos administrativos.

## Incluído

### Solicitações
- Criar solicitação como CLIENT ativo.
- Listar solicitações próprias para CLIENT e somente OPEN para PROVIDER.
- Consultar detalhes com isolamento de propriedade/papel.
- Filtros de descoberta por categoria, modalidade, cidade e estado; paginação padrão 20 e máximo 100.
- Modalidade presencial exige cidade e estado; remoto permite ausência de local.
- Prazo de validade de sete dias calculado pelo backend.
- Cancelamento somente pelo cliente proprietário enquanto OPEN; registro preservado e propostas pendentes passam a CANCELLED.
- Expiração automática recorrente pelo worker BullMQ; reconciliação também ocorre antes de listagens e ações; propostas pendentes passam a EXPIRED.

### Anexos de referência
- Até três arquivos opcionais por solicitação.
- JPG, PNG, WEBP e PDF; limite de 5 MB por arquivo.
- Validação de MIME e assinatura do conteúdo no backend; nomes de arquivo sanitizados.
- Conteúdo armazenado como BYTEA no PostgreSQL; metadados são exibidos na solicitação e download exige sessão e autorização. O limite agregado é 15 MB por solicitação; armazenamento em objeto externo só será considerado se o volume justificar.
- Prestador pode acessar enquanto a solicitação está OPEN e, após contratação, somente se for o prestador contratado; cliente proprietário mantém acesso.

### Propostas
- Criar proposta somente como PROVIDER ativo e para solicitação OPEN não expirada.
- Valor armazenado em centavos inteiros, descrição, prazo estimado e observações opcionais.
- Cliente consulta propostas somente das próprias solicitações; prestador consulta somente as próprias.
- Prestador edita proposta PENDING enquanto a solicitação estiver OPEN; cada edição salva snapshot da versão anterior.
- Prestador pode retirar proposta PENDING; retirada preserva histórico e permite novo envio.
- Cliente pode recusar proposta PENDING da própria solicitação.
- Cliente pode aceitar proposta PENDING da própria solicitação.
- Índice único parcial impede mais de uma proposta PENDING/ACCEPTED do mesmo prestador na mesma solicitação.
- Aceite serializado pelo lock da solicitação e executado em transação: proposta escolhida ACCEPTED, demais PENDING REJECTED, solicitação CONTRACTED e contratação criada.

### Contratação criada pelo aceite
- Cria registro com status `AWAITING_INITIAL_PAYMENT`.
- Persiste valor total em centavos e prazo de 24 horas para início do pagamento do sinal.
- Não inicia cobrança nem declara pagamento confirmado; a integração financeira permanece para a Feature seguinte.

## Fora desta entrega

- Processamento de pagamentos, consulta ao gateway, confirmação do sinal/saldo e reconciliação de transações.
- Cancelamento automático de contratação por ausência de pagamento e eventual reabertura da solicitação.
- Execução do serviço, conclusão, ocorrências, disputas, reembolsos e notificações.
- Endereço completo e compartilhamento de endereço após contratação.
- Exclusão definitiva de solicitações/propostas.

## Critérios de aceite

- [x] Persistência relacional de solicitações, propostas, versões e contratações.
- [x] Criação/listagem/consulta/cancelamento de solicitações com isolamento por papel e proprietário.
- [x] Upload opcional, validação de conteúdo, armazenamento privado e download autorizado de anexos RF-020.
- [x] Filtros e paginação para descoberta de solicitações.
- [x] Validade de sete dias e expiração recorrente.
- [x] Encerramento de propostas pendentes por cancelamento/expiração da solicitação.
- [x] Criação e listagem de propostas com restrição por papel e propriedade.
- [x] Regra de uma proposta ativa por prestador/solicitação reforçada por índice único parcial.
- [x] Edição de proposta PENDING com histórico versionado.
- [x] Retirada, reenvio, recusa e aceite de proposta com validação de estados.
- [x] Aceite atômico, rejeição das demais propostas pendentes e transição da solicitação para CONTRACTED.
- [x] Criação da contratação AWAITING_INITIAL_PAYMENT com deadline de 24 horas.
- [x] Interface web para clientes e prestadores.
- [x] Testes unitários, integração PostgreSQL e E2E executados na CI integrada #1073 (run ID `46547165869`).
- [x] Formatação, lint, typecheck, build e Docker smoke test aprovados na CI integrada #1073.
- [x] Revisão e integração pela PR #40; documentação atualizada nesta auditoria.

## Cenários de validação

| Cenário | Cobertura criada | Resultado |
|---|---|---|
| Cliente cria solicitação e consulta as próprias | Unitário + E2E | Aprovado na CI integrada #1073 |
| Cliente envia anexo válido e prestador autorizado consegue baixar | Unitário + E2E | Aprovado na CI integrada #1073 |
| Prestador descobre solicitações OPEN | Unitário + E2E | Aprovado na CI integrada #1073 |
| Cancelamento encerra propostas pendentes | Unitário + E2E | Aprovado na CI integrada #1073 |
| Expiração encerra propostas pendentes | Unitário | Aprovado na CI integrada #1073 |
| Prestador cria proposta somente para solicitação OPEN | Unitário + E2E | Aprovado na CI integrada #1073 |
| Proposta ativa duplicada por prestador é recusada | Unitário + índice PostgreSQL | Aprovado na CI integrada #1073 |
| Edição preserva versão anterior | Unitário + E2E | Aprovado na CI integrada #1073 |
| Retirada permite novo envio | E2E | Aprovado na CI integrada #1073 |
| Cliente recusa proposta própria | Unitário + E2E | Aprovado na CI integrada #1073 |
| Aceite rejeita as demais e cria contratação | Unitário + E2E | Aprovado na CI integrada #1073 |
| Duplo aceite concorrente é serializado | Lock transacional + constraints | Implementado; teste concorrente PostgreSQL dedicado permanece pendente |

## Verificações

- [x] `pnpm format:check` — CI #1073
- [x] `pnpm lint` — CI #1073
- [x] `pnpm typecheck` — CI #1073
- [x] `pnpm test` — CI #1073
- [x] `pnpm build` — CI #1073
- [x] Testes E2E Chromium — CI #1073
- [x] Migrações Prisma aplicadas em PostgreSQL dedicado — CI #1073
- [x] CI #1073 verde no SHA `abf3c033d45c17f4a40f41d274845937aedaa218`

## Pendências residuais

- O teste concorrente PostgreSQL dedicado para dois aceites simultâneos permanece pendente e deve ser acompanhado como risco de regressão.
- O ciclo de pagamento e execução foi assumido pela FEAT-005, já integrada à `main`.

## Evidências

- PR #40: https://github.com/CampiteliRafael/ponte-servicos/pull/40 — merged em 2026-11-30; merge commit `ff80aa004eba6f3d4b1ff39077331be0cc0a401b`.
- CI dedicada da PR #40 no SHA `7876c86245d94d264c59666eede5b79e3dc1dbcd`: run #656 registrou falha; não é apresentada como aprovação.
- Validação integrada posterior da `main` com FEAT-004 já incorporada: CI #1073, run ID `46547165869`, sucesso no SHA `abf3c033d45c17f4a40f41d274845937aedaa218` (branch da PR #44, baseada na `main` atualizada).
- Execução local pelo assistente nesta auditoria: não realizada.
