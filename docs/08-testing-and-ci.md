# Estratégia de Testes e Integração Contínua

> Status: Prettier, ESLint e Vitest configurados e validados localmente em 2026-11-28. O lockfile está versionado e a instalação frozen da TASK-001 foi validada. O workflow GitHub Actions executou com sucesso em 2026-11-28 (run #15, commit `0d1cc7f`).

## 1. Objetivo

Prevenir regressões e tornar verificável que cada alteração preserva os comportamentos já implementados. A suíte deve priorizar regras críticas e jornadas do produto, não apenas cobertura percentual.

## 2. Camadas de teste

| Camada | Objetivo | Exemplos |
|---|---|---|
| Unitário | Validar unidade isolada rapidamente | Cálculo 50/50, transições, validações, permissões |
| Integração | Validar colaboração entre módulos e infraestrutura | API + banco, transações, repositórios, adaptador HTTP |
| Contrato | Verificar aderência aos contratos internos/externos | Schemas, serialização, respostas do Staging |
| E2E | Validar jornada real da aplicação | Solicitação até contratação e etapas de pagamento |
| Regressão | Reexecutar cenários já corrigidos/entregues | Bugs corrigidos e fluxos críticos existentes |


## 2.1. Testes por Task e validação por Feature

A estratégia de testes acompanha os dois níveis de entrega:

- **Por Task:** criar ou atualizar e executar testes unitários e/ou de integração que cubram o comportamento efetivamente alterado, considerando risco, fronteiras e dependências. Testes de contrato e regressão também entram quando a alteração afetar contratos ou corrigir comportamento existente.
- **Por Feature:** validar os critérios de aceite no conjunto integrado. Executar testes de integração entre as partes relacionadas e E2E para jornadas completas relevantes, quando a aplicação e o ambiente estiverem disponíveis. Incluir regressão dos fluxos que possam ter sido afetados.

Não é necessário criar um teste E2E exclusivo para cada Task técnica. Um cenário pode cobrir várias Tasks e deve ser rastreável aos requisitos e comportamentos correspondentes. Da mesma forma, a conclusão de uma Task não comprova que a Feature esteja entregue.

Para cada camada não aplicável, registrar N/A e a justificativa no check-in. Testes bloqueados por infraestrutura ou dependências devem permanecer identificados como bloqueados, nunca como aprovados. Somente resultados de execuções efetivamente realizadas podem ser registrados como aprovados.

## 3. Cenários prioritários

- Cadastro, autenticação, persistência, expiração e revogação de sessão e autorização por papel.
- Enfileiramento, processamento, falha, retry e idempotência de jobs BullMQ.
- Comportamento de workers quando Redis ou dependências externas estão indisponíveis.
- Isolamento dos dados de clientes, prestadores e administradores.
- Criação, edição, publicação e cancelamento de solicitações.
- Upload, validação e download autorizado de anexos; arquivos inválidos, tipos não permitidos e limites de tamanho.
- Criação, edição versionada, retirada, recusa e aceite de propostas; aceite concorrente e criação única de contratação.
- Envio, alteração, aceite e recusa de propostas.
- Criação e ciclo de vida da contratação.
- Cálculo do pagamento inicial e saldo em centavos, inclusive valores ímpares.
- Uma tentativa ativa por etapa e prevenção de cobranças duplicadas.
- Tratamento de timeout, indisponibilidade, erro HTTP e resposta inválida do gateway.
- Interpretação explícita de `environment: "staging"` e `simulated: true`.
- Persistência local do histórico de tentativas.
- Ocorrências, decisões administrativas e políticas de reembolso.
- Notificações, retenção e exclusão.
- Paginação, filtros, permissões e auditoria.

## 4. Testes do gateway

- Testes unitários do mapeamento de estados e erros não devem depender de rede.
- Testes do adaptador HTTP devem usar servidor falso/mocks controlados.
- Testes contra Staging são de integração externa e devem ser identificados separadamente.
- Nenhum teste pode usar credenciais de produção ou movimentar dinheiro real.
- Respostas simuladas não devem ser tratadas como pagamento real.
- Testes automatizados comuns não devem depender da disponibilidade do provedor.

## 5. Dados e isolamento

- Utilizar dados sintéticos.
- Cada teste deve preparar e limpar seu próprio estado.
- Testes de filas devem usar Redis isolado e verificar explicitamente tentativas, repetição, concorrência e efeitos idempotentes, sem depender de serviços externos reais.
- Evitar dependência de ordem entre testes.
- Não compartilhar estado mutável entre execuções paralelas sem isolamento.
- Credenciais devem vir de secrets/configuração segura e nunca de fixtures versionadas.

## 6. Qualidade local

### 6.0.1. Padrões de formatação e análise estática

As configurações versionadas na raiz são a fonte de verdade:

- **Prettier 3.10.1** (`.prettierrc.json`): `singleQuote: true`, `semi: true`, `trailingComma: "all"` e `printWidth: 80`. As opções não declaradas permanecem nos padrões da versão instalada.
- **ESLint 10.16.0** (`eslint.config.mjs`): configuração flat composta pelo preset `typescript-eslint.configs.recommended`, usando `typescript-eslint` 8.74.0. Não há regras ou overrides adicionais definidos atualmente.
- O ESLint ignora `**/.next/**`, `**/dist/**`, `**/coverage/**`, `**/node_modules/**` e `**/src/generated/**`.
- O Prettier ignora os caminhos listados em `.prettierignore`, incluindo `README.md` e `docs/`. Assim, os documentos Markdown não são cobertos pelo `pnpm format:check` atual e precisam de revisão manual.

Para arquivos de código novos ou alterados, aplique e confira a formatação antes de executar o conjunto de qualidade:

```bash
pnpm exec prettier --write apps/api/src/caminho/arquivo.ts
pnpm exec prettier --check apps/api/src/caminho/arquivo.ts
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Substitua o caminho de exemplo pelos arquivos efetivamente alterados. `pnpm exec prettier --write` deve ser aplicado somente aos arquivos necessários; revise o diff após a formatação. Não desabilite regras ESLint nem altere `.prettierignore` para contornar falhas. O comando `pnpm check` executa as cinco verificações globais (`format:check`, `lint`, `typecheck`, `test` e `build`) na sequência definida no manifesto raiz.

Na CI, a instalação frozen, as migrações e a geração do Prisma Client precedem as verificações de qualidade. A ordem do job é formatação, lint, typecheck, testes e build. Se uma etapa falhar, as seguintes serão ignoradas; `skipped` não significa aprovação.


As ferramentas comuns estão configuradas na raiz do monorepo:

| Ferramenta | Versão | Responsabilidade |
|---|---:|---|
| Prettier | 3.10.1 | Formatação independente do lint |
| ESLint | 10.16.0 | Análise estática |
| typescript-eslint | 8.74.0 | Regras e parser para TypeScript |
| Vitest | 5.1.2 | Testes automatizados |
| Vite | 6.4.6 | Peer dependency explícita do Vitest |
| `unplugin-swc` | 2.0.0 | Transformação TypeScript com SWC nos testes NestJS |
| `@swc/core` | 1.16.22 | Compilador SWC usado pelo plugin |

Scripts disponíveis no manifesto raiz:

| Script | Finalidade |
|---|---|
| `pnpm format` | Aplicar Prettier nos arquivos suportados, sem formatar a documentação mantida separadamente |
| `pnpm format:check` | Verificar formatação sem alterar arquivos |
| `pnpm lint` | Executar ESLint sobre os arquivos TypeScript |
| `pnpm typecheck` | Executar typecheck das aplicações web e API |
| `pnpm test` | Executar a suíte Vitest |
| `pnpm test:unit` | Alias explícito para a suíte unitária |
| `pnpm build` | Gerar os builds web e API |
| `pnpm check` | Executar format:check, lint, typecheck, test e build em sequência |

A configuração do Vitest está na raiz e procura testes em `apps/*/src` com sufixos `.spec.ts` ou `.test.ts`. Os testes unitários são executados em ambiente Node; testes de integração podem utilizar infraestrutura local explicitamente configurada, como o PostgreSQL dedicado da TASK-007. Em 2026-11-28, após a remoção do teste temporário de diagnóstico, a suíte completa passou com 4 arquivos e 6 testes.

A aplicação web contém fluxos funcionais de autenticação, perfil, solicitações, contratações e pagamentos. As jornadas de interface são cobertas pelos testes E2E Playwright em `e2e/`; Vitest cobre testes unitários da API. A cobertura deve ser acompanhada pelos fluxos implementados, não pela descrição histórica de uma página placeholder.

Prettier e ESLint têm responsabilidades separadas. O comando format altera arquivos; format:check é não destrutivo. Não usar format para ocultar diferenças sem revisar o diff.

### 6.1. Integração real com PostgreSQL

Os testes de integração que dependem do PostgreSQL utilizam uma base dedicada configurada por `DATABASE_URL_TEST`, distinta da base indicada por `DATABASE_URL`. A suíte da TASK-007 inicia a API NestJS, conecta pelo Prisma e valida o endpoint técnico HTTP. Localmente, se `DATABASE_URL_TEST` não estiver configurada, o teste é explicitamente ignorado; uma execução ignorada não comprova conectividade real.

Na CI, a TASK-008 configura PostgreSQL 17 como serviço do job, aguarda o healthcheck e cria `ponte_servicos_test` separado do banco inicial `ponte_servicos`. As duas URLs são definidas no ambiente do job, portanto o teste deixa de ser ignorado. A etapa de criação usa o ID do container de serviço fornecido pelo GitHub Actions e executa `createdb` dentro dele. As credenciais são efêmeras, exclusivas do runner e não são secrets reutilizados fora do job.

O teste de integração executa somente `SELECT 1` por meio do endpoint HTTP; não depende de tabelas ou migrations. A validação do workflow deve confirmar que o teste aparece como aprovado, e não como skipped.

### 6.2. Metadados de decorators do NestJS no Vitest (SWC)

**Sintoma observado na TASK-007:** o teste unitário do serviço Prisma conseguia conectar ao PostgreSQL e executar a consulta, mas a aplicação NestJS iniciada pelo teste HTTP respondia HTTP 503 porque a dependência injetada no controller estava indefinida. O problema não era a conexão PostgreSQL, o Prisma Client nem a URL do banco.

**Causa raiz:** a transformação TypeScript padrão do Vitest/Vite (esbuild) não estava emitindo os metadados de decorators, especialmente `design:paramtypes`, que o NestJS utiliza para resolver dependências por injeção de construtor. Assim, o teste conseguia importar a aplicação, mas o container de DI não recebia os metadados esperados.

**Solução adotada:** usar `unplugin-swc` com `@swc/core` na configuração raiz do Vitest. A configuração atual em `vitest.config.ts` é:

```ts
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    swc.vite({
      tsconfigFile: './apps/api/tsconfig.json',
      module: {
        type: 'es6',
      },
    }),
  ],
  test: {
    include: ['apps/*/src/**/*.spec.ts', 'apps/*/src/**/*.test.ts'],
    environment: 'node',
    clearMocks: true,
    restoreMocks: true,
  },
});
```

As dependências ficam nas `devDependencies` da raiz do workspace, pois atendem à transformação executada pelo runner de testes. As versões validadas durante a correção foram `unplugin-swc@2.0.0` e `@swc/core@1.16.22`. O SWC usa o tsconfig da API para respeitar as opções TypeScript/decorator utilizadas pelo NestJS.

**Metadados de reflexão:** a API depende de `reflect-metadata` (dependência de `apps/api`). No teste de integração, garanta que o módulo esteja carregado antes de criar a aplicação NestJS. Não configure `reflect-metadata` em `test.setupFiles` neste arranjo: essa tentativa fez o Vitest/Vite tentar resolver o caminho virtual `/@id/...` e falhou. A importação no próprio arquivo de integração evitou esse problema. Se a ordem dos imports for alterada, confirme que os metadados estejam disponíveis antes da avaliação dos módulos decorados e da inicialização do Nest.

**Diagnóstico recomendado se o problema voltar:**

1. Confirme que o teste usa a configuração raiz do Vitest e que o plugin SWC está ativo.
2. Verifique a instalação e a resolução dos pacotes:
   `pnpm why unplugin-swc`, `pnpm why @swc/core` e `pnpm why reflect-metadata`.
3. Verifique a API JavaScript do SWC (não dependa da existência do executável CLI):
   ```powershell
   pnpm exec node -e "const swc = require('@swc/core'); const result = swc.transformSync('const value: number = 1;', { jsc: { parser: { syntax: 'typescript' } } }); console.log('SWC:', swc.version); console.log(result.code)"
   ```
   O resultado esperado inclui a versão do SWC e JavaScript transformado, sem a anotação TypeScript.
4. Verifique se o plugin pode ser importado:
   `pnpm exec node -e "import('unplugin-swc').then(() => console.log('unplugin-swc: OK')).catch(error => { console.error(error); process.exit(1) })"`.
5. Execute primeiro o teste de integração isolado e depois toda a suíte de health:
   ```powershell
   pnpm exec vitest run apps/api/src/health/database-health.integration.spec.ts
   pnpm exec vitest run apps/api/src/health
   ```
6. Se o endpoint continuar retornando 503, confira a resolução de dependências no `AppModule`, a disponibilidade de `reflect-metadata`, a ordem de carregamento dos módulos e se `DATABASE_URL_TEST` aponta para o banco dedicado. Não conclua que é falha do banco apenas pelo status 503: examine a causa interna sem imprimir URLs, credenciais ou outros segredos.

**Evidência da correção:** após ativar SWC, a integração HTTP passou (1 teste) e a suíte `apps/api/src/health` passou com 2 arquivos e 3 testes. A correção foi registrada no commit `0cc06b1`. O teste de integração só executa quando `DATABASE_URL_TEST` está configurada; uma execução ignorada não comprova conectividade real.

### 6.3. Validação completa local da TASK-007 (2026-11-28)

Após remover o arquivo temporário `apps/api/src/prisma/prisma-vitest-diagnostic.spec.ts` (usado apenas para isolar a conectividade Prisma no Vitest), foi executado `pnpm check` na raiz do monorepo. Resultado observado no PowerShell: `Exit code: 0`.

Verificações aprovadas na mesma execução:
- `pnpm format:check` (Prettier).
- `pnpm lint` (ESLint).
- `pnpm typecheck` (typecheck de Web e API).
- `pnpm test`: 4 arquivos e 6 testes aprovados, incluindo o teste HTTP de integração NestJS + Prisma + PostgreSQL via `DATABASE_URL_TEST`.
- `pnpm build`: build Next.js e `nest build` concluídos sem erro.

Essa evidência comprova a validação local completa no estado executado. Ela não significa que o GitHub Actions já executa o serviço PostgreSQL: a integração PostgreSQL na CI continua no escopo da TASK-008. A regressão específica do endpoint geral também permanece pendente no check-in da TASK-007.

### 6.4. Geração do Prisma Client na CI

**Falha observada:** a execução do GitHub Actions no job [Quality checks](https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46211826767/job/141187063804) falhou no typecheck da API porque o runner limpo não continha o diretório gerado `apps/api/src/generated/prisma`. Os erros indicavam módulo gerado ausente e métodos do Prisma Client (`$queryRaw`, `$connect` e `$disconnect`) inexistentes no tipo de `PrismaService`.

**Causa raiz:** o Prisma Client é artefato gerado e não deve ser presumido como presente no checkout. O ambiente local passava porque o cliente já havia sido gerado anteriormente. O workflow instalava as dependências e iniciava o typecheck sem executar `prisma generate`.

**Correção aplicada ao workflow:** adicionar a etapa `Generate Prisma Client` após a instalação frozen e antes das verificações de qualidade, executando o script já existente:

```yaml
- name: Generate Prisma Client
  run: pnpm --filter @ponte-servicos/api prisma:generate
  env:
    DATABASE_URL: postgresql://ci:ci@localhost:5432/ponte_servicos?schema=public
```

A URL é fictícia e existe somente no ambiente dessa etapa. O arquivo `apps/api/prisma7.config.ts` exige `DATABASE_URL` ao carregar a configuração do Prisma, mas `prisma generate` apenas gera o cliente e não abre conexão com o PostgreSQL. Nenhum segredo, serviço de banco, modelo ou migration é necessário para essa geração.

**Limite da correção:** gerar o Prisma Client não equivale a executar a integração com PostgreSQL. O teste HTTP de integração continua condicionado a `DATABASE_URL_TEST` e pode ser ignorado na CI enquanto o serviço PostgreSQL e a variável de teste não forem configurados no escopo da TASK-008. A execução da pipeline após esta alteração deve ser observada antes de registrar a correção como validada.

## 7. Política de GitHub Actions

A pré-condição de instalação determinística foi atendida: em 2026-11-28, `pnpm install --frozen-lockfile` passou com pnpm 12.18.0, reconhecendo os 3 projetos do workspace. O workflow está implementado em `.github/workflows/ci.yml` e sua execução foi validada no GitHub Actions.

O workflow deverá:
- Rodar em Pull Requests direcionados à branch principal e em push na branch principal.
- Configurar Node.js 26.13.1 e pnpm 12.18.0.
- Executar instalação determinística usando o lockfile versionado.
- Executar pnpm format:check, pnpm lint, pnpm typecheck, pnpm test e pnpm build.
- Utilizar permissões mínimas (`contents: read`), cache pnpm baseado no lockfile e versões de actions fixadas (`actions/checkout@v4.2.2` e `actions/setup-node@v4.4.0`).
- Falhar quando qualquer verificação obrigatória falhar.

A primeira execução (run 1) falhou no passo `Set up Node.js`: o `setup-node` não encontrou o executável `pnpm`, pois o pnpm ainda não havia sido instalado. O workflow foi corrigido para instalar pnpm antes de configurar o cache. A execução #15, no commit `0d1cc7f`, concluiu com sucesso (`conclusion: success`) em 2026-11-28. Todos os passos do job `Quality checks` foram aprovados: instalação do pnpm, configuração do Node, instalação frozen, formatação, lint, typecheck, testes e build. O workflow atual não utiliza segredos nem acessa serviços externos. Não disponibilizar segredos em eventos de Pull Request de forks. Não executar testes contra Staging em cada PR por padrão. Não declarar CI concluída antes de observar uma execução verde no GitHub.

## 8. Proteção contra regressões

- Todo bug corrigido deve ganhar um teste que falhava antes da correção.
- Mudanças em regras existentes devem atualizar os testes relacionados.
- Pull Requests devem explicar comportamento alterado, riscos e testes executados.
- A branch principal deve receber apenas alterações que passem pelas verificações obrigatórias.
- A exigência de aprovação por revisão poderá ser ajustada conforme o fluxo de trabalho individual do repositório.

## 9. Métricas

Cobertura pode ser acompanhada como indicador auxiliar, com metas definidas após a primeira linha de base. Não reduzir qualidade a uma porcentagem. Regras críticas, autorização, cálculos financeiros e transições de estado devem possuir testes explícitos independentemente da cobertura global.


### 6.5. PostgreSQL dedicado no GitHub Actions (TASK-008)

O job `Quality checks` inicia `postgres:17-alpine` como serviço, com healthcheck via `pg_isready`. O banco inicial `ponte_servicos` é criado pelo entrypoint oficial da imagem; antes dos testes, uma etapa cria `ponte_servicos_test` com `createdb` dentro do container do serviço.

O job define:
- `DATABASE_URL`: banco `ponte_servicos`.
- `DATABASE_URL_TEST`: banco `ponte_servicos_test`.

O teste `apps/api/src/health/database-health.integration.spec.ts` deve executar contra a segunda URL e validar que ela é diferente da primeira. O Prisma Client continua sendo gerado antes das verificações. A consulta `SELECT 1` não exige migration. Não adicione tabelas artificiais nem execute `migrate dev` na CI para fabricar um schema de teste.

As credenciais `ci/ci` são valores locais e temporários do container efêmero do workflow, não credenciais de ambiente compartilhado. Não as reutilize em staging ou produção.


## Evidência de validação — TASK-009 Argon2id

- CI #121: [execução GitHub Actions](https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46277832280), commit `874ccb2d4c45e0317fb11a67524d4d998966d3b7`, conclusão `success`.
- Instalação frozen com pnpm 12.18.0, instalação do módulo nativo Argon2, geração do Prisma Client, formatação, lint, typecheck, testes e build aprovados.
- A suíte registrou 5 arquivos e 15 testes aprovados, incluindo 9 testes do `PasswordHasherService`.

A CI aplica as migrações Prisma no banco PostgreSQL dedicado de teste antes da geração do cliente e da execução dos testes de integração. Testes de persistência devem usar `DATABASE_URL_TEST`, nunca o banco principal.


## Evidência de migração e persistência — TASK-010

- CI #125: https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46279017145 — sucesso no commit `5009411861548103ef6d5a1cfb30773436eebe4e`.
- A CI cria `ponte_servicos_test`, aplica as migrations Prisma com `prisma migrate deploy` e só então gera o cliente e executa os testes.
- A suíte aprovou 7 arquivos e 22 testes, incluindo 4 testes de integração com PostgreSQL 17 para contas CLIENT/PROVIDER, hash Argon2id, unicidade de e-mail normalizado e validação antes da persistência.


## Evidência final de migração e persistência — TASK-010

- CI #127: https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46279270128 — sucesso no commit `c36f9180b6b3967aeb5a227f74e3aa5291b34977`.
- A CI cria `ponte_servicos_test`, aplica as migrations Prisma com `prisma migrate deploy` e só então gera o cliente e executa os testes.
- A suíte aprovou 7 arquivos e 23 testes, incluindo 5 testes de integração com PostgreSQL 17 para criação de contas CLIENT/PROVIDER, hash Argon2id, unicidade de e-mail normalizado, validação prévia e rollback transacional.


A integração da TASK-010 também passou na CI #131 da `main`: https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46279485757, commit `5c8b3ea3af4a315106c742da676058ef334eab70`. Migração, Prisma Client, formatação, lint, typecheck, 23 testes e build concluídos com sucesso.


A TASK-011 adiciona migração para `EmailVerificationToken` e testes de integração para emissão, substituição, expiração, uso único e concorrência. A validação da migration e da suíte será registrada após a CI remota da PR.


### 6.6. Concorrência global da admissão Argon2id (TASK-012)

O teste `apps/api/src/auth/argon2-admission.integration.spec.ts` valida a coordenação por locks consultivos PostgreSQL usando quatro instâncias independentes do serviço, cada uma com pool próprio e compartilhando somente o banco. Os cenários verificam:

- Quatro operações ativas simultaneamente e oito requisições ocupando os slots de espera.
- Rejeição genérica de uma 13ª requisição quando todos os slots estão ocupados.
- Limite máximo de quatro operações dentro da seção protegida.
- Recusa de uma requisição enfileirada quando o prazo de admissão de dois segundos expira.
- Liberação dos locks ativos após a conclusão das operações e liberação do slot de fila após timeout.

O teste consulta `pg_locks` para observar os slots reservados, sem criar tabelas auxiliares. Usa exclusivamente `DATABASE_URL_TEST`, exige que ela seja diferente de `DATABASE_URL` e é explicitamente ignorado quando a URL de teste não está configurada. Uma execução ignorada não comprova concorrência PostgreSQL.

A suíte foi aprovada na CI #185 da PR #18, SHA `ef34b11933e007557132e3d482ab8af66d8e39dc`, com 40 testes em 11 arquivos; a CI da main #186, SHA `4c76feec67829f0fdf4b88560dafd6f3760f4fa0`, também passou. A PR #19 acrescentou regressões para falha ao obter conexão, falha durante aquisição de lock e liberação de locks após sucesso/timeout. A CI #189 da PR #19, SHA `9249bcdfcb06fe830ebb1efa4f0149d96073a0b8`, e a CI #190 da main, SHA `6594e29e48325501f59d6a28538afe3bd983ecf0`, passaram. O responsável confirmou `pnpm check` local aprovado após atualizar o projeto. Esses testes verificam coordenação entre conexões/pools independentes no PostgreSQL, mas não substituem o teste de carga no runtime oficial nem medem capacidade/latência sob carga de produção. O teste de carga continua obrigatório antes de produção.

### 6.7. Execução local dos testes E2E

O Playwright exige um banco isolado cujo nome contenha test ou e2e. A configuração lê DATABASE_URL_TEST, JUNTOS_SE_FAZ_API_TOKEN e as variáveis E2E_SUPER_ADMIN_EMAIL, E2E_SUPER_ADMIN_BOOTSTRAP_PASSWORD e E2E_SUPER_ADMIN_PASSWORD do .env da raiz quando não forem definidas no processo, aplica prisma migrate deploy no banco E2E e inicia API/Web em processos próprios. Ela não reutiliza servidores já em execução e recusa executar contra o banco principal.

O superadministrador E2E deve existir somente no banco de teste. Para uma base nova, gere a conta com `pnpm --filter @ponte-servicos/api bootstrap:super-admin`, definindo temporariamente `DATABASE_URL` como `DATABASE_URL_TEST` e os valores `SUPER_ADMIN_BOOTSTRAP_NAME`, `SUPER_ADMIN_BOOTSTRAP_EMAIL` e `SUPER_ADMIN_BOOTSTRAP_PASSWORD`. Guarde no `.env` local, ignorado pelo Git, as três variáveis `E2E_SUPER_ADMIN_*`; nunca use credenciais de produção.

Na primeira execução local, crie o banco de teste se ainda não existir:

```powershell
docker compose exec postgres createdb -U ponte_servicos ponte_servicos_test
```

Confirme que DATABASE_URL_TEST aponta para esse banco e que a porta PostgreSQL corresponde ao mapeamento local do Compose. Depois, libere as portas 3000/3001 e mantenha PostgreSQL/Redis ativos:

```powershell
docker compose stop web api worker
pnpm test:e2e
docker compose up -d
```

O token real de Staging é lido do .env e permanece no backend. Sem token, a jornada E2E de pagamentos é marcada como SKIPPED; isso não valida a integração externa. O cenário não movimenta dinheiro real, pois utiliza exclusivamente o Gateway Staging.

## 9. E2E de autenticação e navegação

Os testes E2E devem acompanhar os destinos e conteúdos reais da aplicação após autenticação:

- Login CLIENT e PROVIDER deve aguardar a navegação para /requests e validar, respectivamente, o conteúdo de solicitações do cliente e oportunidades do prestador.
- As rotas públicas e autenticadas devem renderizar somente seu shell correspondente, sem alterar as URLs existentes.
- Em telas autenticadas, validar navegação por papel, indicador da rota atual, permanência do cabeçalho durante navegação entre funcionalidades e redirecionamento de visitante antes de exibir conteúdo protegido.
- No dashboard de CLIENT/PROVIDER, validar prévias recentes de notificações no conteúdo principal. Em outras rotas autenticadas, validar o ícone, contagem indisponível distinta de zero, popover abaixo do ícone, fechamento por Escape e acesso à central.
- Acessar /login com sessão ativa deve validar o redirecionamento por papel; não deve esperar uma tela intermediária de sucesso.
- Logout deve validar o retorno a /login, a presença do formulário de autenticação e a remoção do cookie de sessão quando aplicável.
- Helpers de autenticação usados por outras jornadas (solicitações, perfis, pagamentos etc.) também precisam refletir esses destinos. Ao alterar o fluxo compartilhado, pesquise todas as suítes que fazem login e atualize suas expectativas.
- Use waitForURL antes de validar conteúdo da página de destino e prefira locators acessíveis (getByRole, getByLabel) que representem o que a pessoa usuária realmente vê.
- Uma execução E2E só é aprovada quando todos os cenários relevantes passam. A aprovação de format, lint, typecheck, testes unitários/integração e build não substitui E2E.

## Evidência local do MVP — 2026-12-01

- `pnpm test:e2e` passou com 15 testes Chromium em 1 worker. A execução usou um banco PostgreSQL de teste novo, aplicou as 16 migrations e removeu o banco temporário ao final.
- A suíte inclui a jornada integrada de ocorrências/cancelamentos e o teste de regressão de contraste e foco da home pública. Depois, o cenário de ocorrências foi ampliado para bloquear uma conta e concluir uma revisão; o teste direcionado passou novamente (1/1).
- `pnpm test` passou com 265 testes aprovados e 1 ignorado; lint, typecheck, build e Prettier nos arquivos alterados também passaram.
- `pnpm check` não passou porque o Prettier global encontrou 49 arquivos fora de formatação. Os arquivos desta entrega passam na verificação direcionada; não houve reformatagem abrangente.
- A execução E2E registrou um aviso não bloqueante de depreciação do pacote `pg` relacionado a chamadas concorrentes a `client.query()`.
- A CI para o SHA final permanece pendente. Os resultados locais não substituem a validação do workflow no commit/PR que vier a ser publicado.

## 10. Diagnóstico de falhas E2E na CI

1. Identifique o primeiro teste e a primeira asserção que falharam; retries repetem o mesmo defeito e não constituem evidência independente.
2. Consulte screenshot/trace/vídeo do Playwright quando disponíveis para confirmar a página e o estado apresentados.
3. Diferencie erros SQL emitidos por cenários negativos intencionais da exceção que efetivamente encerrou o teste. O log do banco isoladamente não determina a causa.
4. Corrija a expectativa ou a implementação de acordo com o requisito aprovado; não enfraqueça nem remova cobertura para obter CI verde.
5. Registre o SHA da execução e repita a validação após cada correção. Somente o resultado do SHA final pode ser usado como evidência de aprovação.


## Cobertura de notificações internas (FEAT-007)

- Unitários: idempotência da criação, prazo de 90 dias, isolamento por destinatário, resolução autorizada do destino, leitura individual/em massa e limpeza de vencidas.
- Integração/E2E: eventos de proposta recebida, aceite/recusa, confirmação de pagamento e conclusão do serviço; leitura individual e em massa na interface.
- BFF: allowlist de rotas e métodos para listagem, contador e operações de leitura.
- A execução de CI deverá aplicar a migration PostgreSQL, gerar o Prisma Client e executar os testes E2E sobre a stack real. Não considerar a feature validada apenas pela cobertura unitária.


## Diagnóstico de falhas de inicialização em testes NestJS

Testes de integração que inicializam uma aplicação NestJS devem configurar `abortOnError: false` no `NestFactory.create` quando a intenção é validar falhas dentro do runner. O padrão de aborto do Nest pode encerrar o processo de teste com `SIGABRT` e esconder a exceção original; propagar a exceção permite que Vitest registre a causa real. Não desabilite logs de erro durante diagnóstico. Após a correção, mantenha a propagação da exceção para evitar encerramentos opacos.
