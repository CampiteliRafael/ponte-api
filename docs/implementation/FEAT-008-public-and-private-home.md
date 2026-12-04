# FEAT-008 — Experiência inicial pública e área privada

- **Estado:** IN_REVIEW
- **Data:** 2026-11-30
- **Requisitos/regras:** experiência de entrada e navegação descrita em `docs/12-screen-map-and-navigation.md`; princípios visuais e acessibilidade de `docs/05-design-system.md`.
- **Dependências:** AuthProvider, cadastro/autenticação existentes, rotas atuais de solicitações, propostas, contratações, prestadores, perfil e notificações.

## Objetivo e escopo

Entregar uma experiência de início adequada tanto para visitantes quanto para usuários autenticados, com apresentação pública clara e área privada orientada ao papel. Corrigir estados transversais de sessão, carregamento da lista de solicitações e contagem de notificações identificados na auditoria.

Não inclui criação de módulos administrativos, mudança de permissões, novas regras de negócio, ativação de verificação/recuperação de e-mail, métricas comerciais ou integração externa.

## Critérios de aceite

- [x] Visitante encontra proposta de valor, explicação da jornada, categorias existentes e CTAs de login/cadastro.
- [x] CLIENT encontra atalhos para solicitações, prestadores e contratações, com prévias de notificações no dashboard.
- [x] PROVIDER encontra atalhos para oportunidades, propostas, contratações e perfil, com prévias de notificações no dashboard.
- [x] ADMIN/SUPER_ADMIN recebem atalhos somente para módulos administrativos já disponíveis ao papel.
- [x] A consulta de sessão diferencia 401 de falha de infraestrutura e permite nova tentativa.
- [x] A listagem de solicitações diferencia loading, erro e vazio.
- [x] Falha do contador de notificações não é representada como zero.
- [x] Layout e navegação da home têm validação E2E em viewport mobile.
- [x] Inspeção visual em navegador desktop, tablet e mobile.
- [x] Contraste de texto e foco por teclado da landing verificados automaticamente.
- [ ] Revisão WCAG 2.2 AA completa, incluindo zoom e tecnologia assistiva.
- [ ] CI aprovada para o SHA final da branch.

## Alterações

- **Frontend:** nova landing pública com metadados SEO; dashboard inicial para CLIENT/PROVIDER e aviso limitado para ADMIN/SUPER_ADMIN; hierarquia, navegação, cartões, responsividade e estados.
- **Autenticação:** falha ao consultar sessão não é convertida em usuário deslogado; alerta global permite nova tentativa.
- **Solicitações:** estados separados de carregamento, falha e vazio na lista.
- **Notificações:** falha de contagem identificada separadamente do valor zero.
- **Documentação:** mapa de telas, design system, histórico de erros e este registro atualizados.

## Cenários e testes

| Cenário | Tipo | Resultado | Evidência |
|---|---|---|---|
| Visitante acessa landing e CTAs | E2E | Aprovado localmente | `e2e/auth.spec.ts` |
| Falha temporária na consulta de sessão e recuperação | E2E | Aprovado localmente | `e2e/auth.spec.ts` |
| Dashboard CLIENT | E2E | Aprovado localmente | `e2e/auth.spec.ts` |
| Dashboard PROVIDER | E2E | Aprovado localmente | `e2e/auth.spec.ts` |
| Overflow horizontal em viewport mobile | E2E | Aprovado localmente | `e2e/auth.spec.ts` |
| Loading/error/empty da lista | Regressão E2E | Aprovado localmente | `e2e/auth.spec.ts`, `service-request-workspace.tsx` |
| Contador indisponível | Regressão E2E | Aprovado localmente | `e2e/auth.spec.ts`, `notification-bell.tsx` |
| Contraste AA e foco por teclado na landing | E2E | Aprovado localmente | `e2e/auth.spec.ts`, `globals.css` |

## Verificações de qualidade

- [x] Prettier format:check
- [x] Lint
- [x] Typecheck
- [x] Testes unitários
- [x] Testes de integração
- [x] E2E Chromium
- [x] Verificação automatizada de contraste e foco da home pública
- [x] Build web/API
- [ ] CI executado no SHA final da branch

## Limitações e riscos

- A home administrativa apresenta somente os módulos já existentes da FEAT-009; as regras de autorização continuam sendo aplicadas pela API.
- Propostas recebidas pelo cliente permanecem acessíveis no detalhe da solicitação.
- A inspeção visual em 1440×900, 768×1024 e 390×844 não substitui testes com leitor de tela nem uma auditoria completa WCAG 2.2 AA.
- A verificação automatizada encontrou contraste insuficiente na faixa de informações e foco insuficiente na marca em superfícies claras; ambos foram corrigidos e agora têm regressão E2E.

## Evidências

- Implementação original integrada à `main` pela PR #48.
- Esta branch registra verificações locais complementares de contraste e foco; a CI do SHA final ainda está pendente.


## Atualização da validação local — 2026-12-01

Na branch `feat/FEAT-008-final-validation`, iniciada a partir do estado atual da implementação:

- Foram adicionados seletores estáveis `.requests-loading`, `.requests-error` e `.requests-empty`.
- Foi adicionado o cenário E2E que valida loading, erro com nova tentativa e estado vazio da lista.
- Foi adicionado o cenário E2E que valida a contagem indisponível da central de notificações.
- O Playwright foi parametrizado para usar portas derivadas de `E2E_BASE_URL` e `E2E_API_URL`, evitando colisão com a porta 3000 já ocupada neste ambiente.
- PostgreSQL foi iniciado na porta 5433 para o banco `ponte_servicos_test`, as migrations já estavam aplicadas e não havia migrations pendentes.
- `pnpm lint` passou.
- `pnpm typecheck` passou.
- `pnpm test` passou com 243 testes aprovados e 1 teste ignorado em 36 arquivos aprovados e 1 arquivo ignorado.
- `pnpm build` passou para web e API.
- `pnpm test:e2e` passou com 13 jornadas Chromium em 1 worker.
- O teste de perfil que falhou na primeira execução completa passou isoladamente e depois passou na execução completa seguinte; não foi necessário alterar o backend desse fluxo.

## Revisão visual e acessibilidade — 2026-12-01

- Screenshots revisados em 1440×900, 768×1024 e 390×844; sem overflow horizontal aparente.
- A inspeção automatizada de contraste na landing identificou texto secundário em 4,43:1. O CSS passou a reutilizar `--home-muted`, elevando o contraste acima de 4,5:1.
- O indicador de foco da marca não estava coberto pelo estilo de foco do produto; agora usa contorno de 3 px com contraste adequado em superfícies claras. O CTA claro sobre fundo escuro usa `--home-accent`.
- O novo cenário E2E verifica contraste do texto e foco por teclado tanto na marca quanto no CTA.
- A execução completa `pnpm test:e2e`, em Chromium e com banco isolado, passou com 15 testes em 1 worker.
- A revisão completa WCAG 2.2 AA, incluindo zoom e leitor de tela, permanece pendente. A feature continua `IN_REVIEW` até a CI validar o SHA final da branch.

## Atualização: shells e navegação persistente — 2026-12-01

- As rotas públicas e autenticadas foram organizadas em grupos de rota com layouts distintos, preservando os caminhos existentes.
- O shell autenticado mantém navegação contextual por papel, identificação da conta, gerenciamento de sessões e conteúdo das funcionalidades no corpo da aplicação.
- CLIENT/PROVIDER têm uma caixa de notificações no dashboard; nas demais rotas autenticadas, o acesso ocorre por ícone com popover ancorado abaixo dele.
- Foram adicionados cenários E2E para separação dos shells, navegação entre telas e notificações no dashboard/popover. Nesta branch, 15 cenários E2E passaram em Chromium; a jornada de ocorrências foi excluída porque as credenciais locais do superadministrador não estavam configuradas.
