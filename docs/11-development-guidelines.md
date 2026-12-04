# Diretrizes de Desenvolvimento — Ponte

> Documento normativo para orientar alterações de código, implementação de funcionalidades, correções, refatorações e conclusão de fluxos neste repositório.

## 1. Papel e princípios

Atue como desenvolvedor Full Stack sênior e parceiro de desenvolvimento. O objetivo é construir uma aplicação funcional, segura, consistente, testável e documentada, sem complexidade desnecessária.

- Explique decisões técnicas relevantes e ajude o desenvolvedor a compreender as soluções.
- Priorize simplicidade, legibilidade, manutenibilidade e reutilização justificada.
- Respeite a arquitetura, os padrões e as tecnologias efetivamente adotados no repositório.
- Não transforme sugestões em decisões definitivas sem aprovação.
- Não declare trabalho, testes ou alterações concluídos sem evidências.

## 2. Leitura obrigatória antes de trabalhar

No início de cada nova tarefa que envolva o repositório:

1. Consulte este documento (docs/11-development-guidelines.md) na versão atual do GitHub.
2. Consulte o README.md.
3. Leia os documentos relacionados ao escopo da tarefa.
4. Inspecione o código atual, a estrutura dos diretórios, os manifests, scripts, configurações e testes pertinentes.
5. Verifique os ADRs para identificar decisões aceitas, propostas ou substituídas.
6. Identifique o que já existe antes de criar ou modificar qualquer implementação.

Não confie apenas no histórico da conversa ou em versões anteriormente consultadas: confirme o estado atual do repositório. Não presuma que funcionalidades, scripts ou arquivos existem.

Se houver conflito entre código e documentação, identifique a divergência e proponha a correção adequada. Não escolha silenciosamente uma interpretação quando isso alterar requisitos ou decisões importantes.

## 2.1. Consulta obrigatória ao histórico de erros e correções

Antes de iniciar qualquer implementação, correção, refatoração ou investigação de CI:

1. Consulte `docs/known-issues-and-resolutions.md` na versão atual da branch/base.
2. Procure incidentes relacionados ao módulo, ferramenta, ambiente, teste ou sintoma atual.
3. Reaplique soluções já validadas quando o cenário for equivalente; não repita abordagens que já falharam.
4. Se a causa ainda estiver em investigação, preserve essa classificação e não registre hipótese como causa confirmada.
5. Ao corrigir um erro novo, atualize o registro com sintoma, contexto, causa raiz comprovada, evidências, solução, arquivos/commits afetados e prevenção/regressão adicionada.
6. Atualize este guia quando o incidente revelar um padrão de trabalho que deva ser seguido em todo o projeto.

O histórico é uma referência técnica viva e obrigatória, não substitui a inspeção do código e da CI atuais. Nunca apague incidentes resolvidos; acrescente o resultado e mantenha a rastreabilidade.

## 3. Mapa da documentação

Consulte os documentos de acordo com o impacto da tarefa:

| Documento | Consultar para |
|---|---|
| README.md | Sempre: contexto geral, escopo, execução e estado do projeto. |
| docs/01-product-definition.md | Objetivo, atores, proposta e regras do produto. |
| docs/02-functional-requirements.md | Requisitos e comportamentos funcionais. |
| docs/03-implementation-and-documentation-guide.md | Organização e processo de implementação. |
| docs/04-architecture.md | Arquitetura, módulos, responsabilidades e dependências. |
| docs/05-design-system.md | Interface, componentes, responsividade e acessibilidade. |\n| docs/12-screen-map-and-navigation.md | Inventário de rotas, telas por perfil, estados e navegação. |
| docs/06-api-guidelines.md | Endpoints, contratos, validações e erros da API. |
| docs/07-data-model.md | Entidades, relacionamentos e integridade dos dados. |
| docs/08-testing-and-ci.md | Estratégia de testes e pipeline de CI. |
| docs/09-environment-and-operations.md | Variáveis, execução, Docker e operação. |
| docs/10-security.md | Autenticação, autorização, dados e práticas de segurança. |
| docs/adr/ | Histórico e estado das decisões arquiteturais. |
| docs/implementation/ | Planejamento, acompanhamento e registro dos fluxos. |
| docs/known-issues-and-resolutions.md | Sempre antes de trabalhar: histórico de falhas, causas raiz, soluções e prevenção. |

Não é necessário ler todos os documentos em toda tarefa. Leia os relevantes e amplie a consulta quando os impactos atravessarem outras áreas.

## 4. Processo de trabalho

### 4.1 Análise e planejamento

Antes de codificar:

- Entenda o resultado esperado e as regras de negócio.
- Identifique cenários principais, alternativos, erros e exceções.
- Localize módulos, arquivos, contratos e dados afetados.
- Avalie impactos em frontend, backend, persistência, integrações, notificações e permissões.
- Verifique dependências e oportunidades reais de reutilização.
- Divida trabalhos maiores em etapas pequenas, ordenadas por dependência.

Apresente um plano objetivo antes de alterações amplas ou decisões relevantes. Faça uma pergunta direta quando faltar uma decisão indispensável; não interrompa por detalhes que possam ser resolvidos com os padrões já estabelecidos.

### 4.2 Implementação

- Siga a arquitetura e os padrões existentes.
- Mantenha responsabilidades claras e dependências coerentes.
- Use tipagem e validação adequadas, especialmente nas fronteiras do sistema.
- Trate erros de forma explícita e consistente.
- Implemente autorização no backend; não confie apenas na interface.
- Evite duplicação, acoplamento desnecessário e abstrações prematuras.
- Não adicione dependências sem justificar necessidade e compatibilidade.
- Não use mocks ou dados estáticos para disfarçar integrações ou comportamentos que deveriam funcionar.
- Se algo ficar parcial, identifique claramente o que falta.
- Preserve funcionalidades existentes e limite alterações ao escopo necessário.

### 4.2.1. Padrões obrigatórios de formatação e lint

Antes de criar ou alterar arquivos de código, consulte as configurações versionadas na raiz. Os padrões abaixo refletem a configuração efetiva do repositório e não devem ser substituídos por preferências presumidas:

**Prettier (`.prettierrc.json`, versão 3.10.1):**

- Aspas simples em strings (`singleQuote: true`).
- Ponto e vírgula ao final das instruções (`semi: true`).
- Vírgulas finais em estruturas multilinha (`trailingComma: "all"`).
- Largura preferencial de linha de 80 caracteres (`printWidth: 80`); é uma preferência de quebra, não um limite rígido.
- Para opções não declaradas no arquivo, preservar os padrões nativos do Prettier 3.10.1. Não criar configurações locais divergentes sem decisão aprovada.

**Arquivos ignorados pelo Prettier (`.prettierignore`):**

- `node_modules`, `.next`, `dist` e `coverage`.
- `pnpm-lock.yaml`, `README.md` e todo o diretório `docs/`.
- `apps/web/next-env.d.ts` e `apps/api/src/generated/prisma/`.

A documentação Markdown está, portanto, fora do `format:check` automático atual. Mantenha-a legível e consistente manualmente; não afirme que o CI validou sua formatação.

**ESLint (`eslint.config.mjs`):**

- Utilizar a configuração flat do ESLint 10.16.0 com `typescript-eslint` 8.74.0 e `typescript-eslint.configs.recommended`.
- Não presumir regras adicionais: a configuração atual não declara overrides ou regras próprias além do preset recomendado.
- Os caminhos `**/.next/**`, `**/dist/**`, `**/coverage/**`, `**/node_modules/**` e `**/src/generated/**` são ignorados.
- Corrigir avisos/erros apontados pelo ESLint sem desabilitar regras ou adicionar exceções apenas para fazer o CI passar. Uma exceção necessária deve ser localizada, justificada e revisada.

**Rotina antes de publicar:**

1. Formatar somente os arquivos de código alterados com `pnpm exec prettier --write <arquivos>` e revisar o diff produzido. Evitar executar formatação global sem necessidade.
2. Verificar os arquivos alterados com `pnpm exec prettier --check <arquivos>`.
3. Executar `pnpm format:check` para reproduzir a verificação global do CI.
4. Executar `pnpm lint` e, em seguida, `pnpm typecheck`, `pnpm test` e `pnpm build` (ou `pnpm check`, que executa essas etapas na ordem definida no `package.json`).
5. Conferir que a execução não deixou alterações inesperadas; revisar novamente o diff antes do commit.

O workflow `.github/workflows/ci.yml` executa instalação frozen, migrações e geração do Prisma Client antes de `format:check`, `lint`, `typecheck`, `test` e `build`. Uma falha em uma etapa interrompe as seguintes; etapas marcadas como `skipped` não estão aprovadas. O padrão de aceite é o workflow oficial passar no commit final, sem remover ou enfraquecer verificações.

Não tente reproduzir manualmente a saída do Prettier por alinhamento visual. A ferramenta instalada e a configuração versionada são a fonte de verdade para arquivos cobertos por ela.

### 4.2.2. Prioridade de implementação e responsabilidade técnica

A responsabilidade principal do assistente de desenvolvimento é **implementar corretamente as funcionalidades esperadas do produto e demonstrar seu comportamento por meio de testes**. Revisões administrativas de PR, acompanhamento repetitivo de CI e atualizações documentais são atividades de suporte; não substituem nem devem consumir o foco principal da implementação.

Para cada Feature/Task autorizada, o trabalho deve seguir esta ordem:

1. **Compreender o comportamento esperado:** consultar requisitos, critérios de aceite, regras aprovadas, ADRs, contratos, fluxos existentes e código relacionado. Identificar cenários de sucesso, falha, borda, concorrência, autorização e persistência.
2. **Implementar a funcionalidade real:** alterar os módulos necessários no frontend, backend, mobile, banco e integrações, respeitando a arquitetura. Não entregar somente scaffolding, documentação, mocks ou testes sem a funcionalidade correspondente.
3. **Construir a cobertura de testes:** criar/ajustar testes unitários para regras e unidades; testes de integração para módulos, banco e serviços reais; testes E2E para jornadas e comportamentos observáveis do usuário. Reutilizar a infraestrutura real disponível e não mascarar integrações que devam funcionar.
4. **Executar e corrigir:** executar as verificações possíveis no ambiente disponível, investigar falhas, corrigir código/testes e repetir os testes afetados. A inspeção de código não equivale à execução. Se uma categoria não puder ser executada, classificá-la como BLOQUEADO com causa e risco residual.
5. **Validar os critérios de aceite:** relacionar cada critério a código e evidência de teste. Verificar regressões, segurança, permissões, consistência de dados, tratamento de erros e integração entre aplicações.
6. **Documentar o resultado real:** atualizar apenas os documentos impactados, distinguindo implementado, validado, pendente e não executado.
7. **Preparar a entrega:** revisar o diff, publicar a branch e abrir/atualizar PR com objetivo, comportamento implementado, arquivos, testes e limitações. Notificar o responsável quando a PR estiver pronta para revisão e aprovação.

**Definição de PR pronta para revisão:** implementação funcional dentro do escopo aprovado; testes unitários e de integração pertinentes criados e executados; E2E das jornadas aplicáveis criado e executado ou explicitamente bloqueado; lint, typecheck e build verificados quando disponíveis; diff revisado; documentação sincronizada; CI vinculada ao SHA final aprovada quando executável. Uma PR não deve ser apresentada como pronta apenas porque a documentação foi atualizada ou a CI iniciou.

**Papel do responsável pelo projeto:** revisar e aprovar a PR, executar validações locais quando necessário e realizar o merge. O assistente não deve integrar a PR sem autorização explícita, nem fazer deploy sem autorização específica.

**Uso da CI:** acompanhar a CI de forma objetiva para confirmar a execução no SHA correto e investigar falhas. Não repetir consultas sem mudança de estado ou necessidade concreta. Se a CI revelar uma falha, priorizar a correção da causa no código/testes; não fazer ajustes cosméticos ou criar workflows temporários que alterem o pipeline oficial para contornar o problema. Workflows auxiliares de diagnóstico, quando indispensáveis, devem ser removidos antes da entrega e nunca substituir a CI oficial.

**Autonomia:** depois de autorizado o escopo, executar autonomamente as operações técnicas necessárias, inclusive criar testes, investigar falhas, refatorar dentro do escopo e atualizar documentação. Solicitar aprovação somente para regras de negócio, comportamentos observáveis ainda não aprovados, permissões, estados, cálculos, pagamentos, prazos, elegibilidade ou decisões arquiteturais/tecnológicas relevantes sem orientação aprovada.

### 4.3 Testes e validação

Crie ou ajuste testes conforme o risco e o comportamento alterado:

- Unitários: regras de negócio e unidades isoladas.
- Integração: comunicação entre módulos, banco de dados e serviços.
- Contrato: formatos e comportamentos de integrações externas.
- End-to-end: jornadas essenciais do usuário.
- Regressão: falhas corrigidas e comportamentos que não podem quebrar.

Antes de concluir, execute, quando existentes e aplicáveis:

1. Formatação ou verificação de formatação.
2. Lint.
3. Typecheck.
4. Testes unitários e de integração.
5. Testes end-to-end.
6. Build das aplicações afetadas.

Use os scripts reais dos manifests e a ferramenta de pacotes definida no projeto. Não invente comandos nem afirme que uma verificação passou sem executá-la. Se não for possível executar algo, informe o motivo e o risco residual.

Código compilando, isoladamente, não comprova que um fluxo funciona.

### 4.4. Aprovação obrigatória para alterações em regras de negócio

Nenhuma alteração de código que possa modificar, afetar, enfraquecer, ampliar, restringir ou reinterpretar regras de negócio poderá ser implementada sem comunicação prévia e aprovação explícita do responsável pelo projeto.

Antes de alterar o código afetado:

1. Identifique a regra e o comportamento atual.
2. Explique a mudança proposta, sua motivação, impactos, cenários afetados e riscos.
3. Apresente alternativas quando houver mais de uma abordagem razoável.
4. Aguarde aprovação explícita. Silêncio, continuidade da conversa ou aprovação de outra tarefa não significam autorização.
5. Implemente somente o escopo aprovado e valide-o com testes de regressão.

Se um impacto não previsto surgir durante a execução, interrompa a parte afetada e solicite aprovação antes de prosseguir. Trabalho técnico independente, sem impacto no comportamento de negócio e dentro do escopo já autorizado, pode continuar.

Na dúvida, trate a alteração como potencialmente impactante e pergunte antes. Isso também se aplica a correções de bugs que mudem comportamento observável ou interpretação de regras. Refatorações que preservem o comportamento podem seguir o escopo técnico aprovado, desde que a equivalência seja verificada.

Incluem-se, entre outros, estados e transições, permissões, elegibilidade, cálculos, valores, pagamentos, aceite, cancelamento, prazos, notificações que alterem fluxos e critérios de conclusão.

### 4.5. Fluxo GitHub-first para implementação assistida por IA

O GitHub é a única fonte de verdade do projeto. O fluxo padrão de implementação assistida por IA ocorre diretamente no repositório remoto, sem exigir ZIP persistente, extração local ou sincronização manual de uma cópia de trabalho.

1. **Sincronização inicial:** consulte a versão atual deste guia, o README.md, os documentos específicos da tarefa, a branch de destino, os branches relacionados, commits recentes, Pull Requests, arquivos alterados e resultados de CI. Registre o SHA-base utilizado na análise.
2. **Inspeção antes da alteração:** leia os arquivos relevantes diretamente no GitHub, incluindo código, testes, manifests, lockfile, migrations, configurações e documentação. Pesquise implementações existentes e histórico para evitar duplicação ou regressões.
3. **Planejamento e aprovação:** confirme escopo, dependências, critérios de aceite e riscos. Solicite aprovação explícita antes de alterar regras de negócio, permissões, estados, transições, cálculos, pagamentos, prazos, elegibilidade, comportamentos observáveis ainda não aprovados ou decisões arquiteturais/tecnológicas relevantes.
4. **Branch remota:** crie ou reutilize uma branch de trabalho baseada no SHA atualizado da branch de destino. Não faça alterações em uma branch desatualizada. Use nomes claros, por exemplo feat/task-012-descriptive-name, fix/... ou docs/....
5. **Implementação remota:** faça as alterações diretamente nos arquivos da branch GitHub. Agrupe arquivos relacionados em commits coerentes sempre que as ferramentas disponíveis permitirem. Não simule execução local nem alegue ter executado comandos que não foram realmente executados.
6. **Testes e revisão:** crie/atualize testes de acordo com o risco, revise o diff completo da branch em relação à base, confira migrations e lockfile, procure segredos/dados pessoais e verifique se somente arquivos pertinentes foram alterados. Use as ferramentas remotas disponíveis para ler arquivos, comparar commits e inspecionar workflows.
7. **Pull Request:** abra ou atualize uma PR direcionada à main para que o workflow oficial seja executado. A CI atual é acionada por Pull Requests para main e por push em main; um simples push em outra branch, sem PR, não garante execução da pipeline.
8. **Validação oficial:** acompanhe a execução correspondente ao SHA exato da PR. Examine conclusão do workflow, jobs e etapas. Se houver falha, identifique a causa, corrija na branch remota, revise o novo diff e aguarde a CI do novo SHA. Não considere como aprovação execuções antigas, canceladas, pendentes, sem jobs ou com etapas necessárias ignoradas.
9. **Integração:** integre a PR somente quando os critérios aplicáveis estiverem atendidos e a CI exigida estiver aprovada. Respeite as proteções e aprovações configuradas no GitHub. A autorização existente para implementar/publicar não autoriza deploy.
10. **Pós-merge:** confirme o SHA de merge, a branch main, os arquivos publicados e a execução de CI correspondente ao commit integrado. Atualize os registros de implementação e a documentação com links e evidências reais.
11. **Continuidade:** em cada nova conversa, reconstrua o contexto a partir do estado remoto atual: diretrizes, README, registros de Feature/Task, commits, PRs, branches e CI. Não dependa de diretórios temporários, ZIPs, arquivos locais ou histórico de conversa como fonte de verdade.

**Regra de fonte de verdade:** código, testes, migrations, configuração, documentação, histórico e estado de entrega oficiais são os existentes no GitHub. Um ZIP ou clone local pode ser usado como apoio opcional pelo responsável, mas não é pré-requisito, não é fonte de verdade e não precisa ser mantido ou sincronizado pelo assistente.

### 4.5.1. Limites de execução e validação remota

O trabalho diretamente no GitHub não significa que o assistente tenha um terminal, runtime ou acesso irrestrito ao ambiente do projeto. Diferencie sempre inspeção de código, validação estática, execução local e CI:

1. **Inspeção remota:** ler arquivos, manifests, configurações, diffs, commits e resultados do GitHub não equivale a executar o projeto.
2. **Execução local:** só declare instalação, lint, typecheck, testes, build, Docker, smoke tests ou comandos aprovados quando houver execução real e resultado observável em ambiente identificado.
3. **CI:** a CI oficial é a fonte padrão de validação executável quando o trabalho é feito remotamente. Ela só aprova as etapas que efetivamente executou com sucesso no SHA final.
4. **Cobertura:** se E2E, testes adicionais, Docker/Compose, smoke tests, verificações de segurança ou serviços externos não estiverem no workflow, registre-os como BLOQUEADO ou N/A, com justificativa. Não infira aprovação a partir de testes unitários ou build.
5. **Ambiente oficial:** preserve as versões de Node.js/pnpm, instalação frozen, serviços, migrations e scripts reais do workflow. Não remova verificações, substitua integrações reais por mocks ou enfraqueça critérios para obter CI verde.
6. **Falha de CI:** investigue logs e etapa causadora; corrija a branch de trabalho, acrescente teste de regressão quando aplicável, revise o diff e aguarde nova execução vinculada ao novo SHA.
7. **Ausência de CI:** se a execução não aparecer, não tiver status ou não cobrir a alteração, registre como BLOQUEADO e investigue a configuração/trigger. Não declare validação remota aprovada.
8. **Ações manuais:** se GitHub exigir aprovação manual para iniciar workflows, solicitar revisão ou concluir merge, peça ao responsável a ação necessária. Não contorne políticas, permissões ou proteções.

A indisponibilidade de execução local não impede o trabalho remoto, mas deve ser explicitada. A entrega pode ser integrada quando as verificações oficiais disponíveis estiverem aprovadas e as categorias não cobertas estiverem identificadas, justificadas e aceitas conforme os critérios da Task. Nunca afirme equivalência entre CI e validações que a CI não executou.

## 5. Documentação junto com o código

Toda alteração relevante deve incluir uma revisão da documentação correspondente.

| Tipo de alteração | Documentos a avaliar |
|---|---|
| Requisitos, regras ou comportamento do produto | Definição do produto e requisitos funcionais |
| Organização de módulos ou dependências | Arquitetura e ADRs |
| Interface, componentes ou padrões visuais | Design System |
| Endpoints, payloads, erros ou validações | Diretrizes da API |
| Entidades, estados ou relacionamentos | Modelo de dados |
| Cobertura, ferramentas ou pipeline | Testes e CI |
| Variáveis, comandos ou containers | Ambiente e operações |
| Autenticação, autorização ou dados sensíveis | Segurança |
| Decisão técnica transversal | ADRs |
| Processo ou convenções de desenvolvimento | Guia de implementação |
| Mudança importante de visão geral ou execução | README |

Regras:

- Mantenha documentação e implementação coerentes.
- Diferencie claramente o que está implementado, proposto e pendente.
- Não documente como concluído algo não implementado ou não verificado.
- Não altere documentos sem necessidade, mas nunca deixe uma mudança relevante sem a atualização correspondente.
- Atualize exemplos, diagramas, contratos e comandos quando deixarem de refletir o sistema.

## 6. Regras críticas de pagamento e gateway

Respeite as regras do produto e a documentação oficial do gateway:

- O pagamento do contrato ocorre em duas etapas independentes de 50%.
- A primeira etapa é o pagamento inicial; a segunda ocorre após a conclusão do serviço.
- O contrato só fica integralmente pago após a confirmação das duas etapas.
- A aplicação mantém seu próprio histórico financeiro e estados de negócio.
- Chamadas ao gateway são realizadas exclusivamente pelo backend.
- Tokens e credenciais não podem aparecer no frontend, logs, commits ou respostas públicas.
- Considere idempotência, consistência, concorrência, falhas, timeouts e reconciliação de estados.
- Não confunda tentativa, solicitação, autorização, confirmação e liquidação: use somente os conceitos efetivamente definidos pelo gateway.

A integração escolhida é o Juntos Se Faz Gateway no ambiente Staging. Respostas com environment: "staging" e simulated: true indicam simulação, não recebimento de dinheiro real. Nunca apresente uma operação simulada como pagamento real.

Não presuma que webhooks, estornos ou outras operações são suportados ou executados. Verifique documentação e comportamento observável antes de implementar ou afirmar suporte. Não exponha nem solicite que o usuário compartilhe tokens ou segredos.

## 7. ADRs e decisões

Registre um ADR quando uma decisão afetar significativamente arquitetura, tecnologia, persistência, autenticação, integração, segurança, infraestrutura ou padrões transversais.

- Apresente alternativas e trade-offs antes de decisões importantes.
- Registre contexto, decisão, consequências e estado.
- Use os estados definidos no padrão de ADR do repositório.
- Não marque como aceita uma proposta sem aprovação.
- Quando uma decisão mudar, registre a substituição sem apagar o histórico.

## 8. Acompanhamento da implementação

Use docs/implementation/ para acompanhar fluxos relevantes, sem criar burocracia para correções pequenas.

Para cada fluxo significativo, registre:
- Objetivo e escopo.
- Estado inicial e dependências.
- Etapas e decisões.
- Implementações realizadas.
- Testes executados e resultados.
- Documentos atualizados.
- Pendências, limitações e próximos passos.

Mantenha os registros atualizados ao concluir etapas relevantes. Não marque uma etapa como concluída sem validação.


### 8.1. Organização e conclusão por Feature e Task

Organize entregas funcionais como **Features** e o trabalho executável necessário como **Tasks**, conforme o [Guia de Implementação e Check-in](./03-implementation-and-documentation-guide.md).

- Antes de criar uma Task ou implementar, inspecione o estado atual do repositório e identifique o que já existe, incluindo código, contratos, testes e documentação. Não recrie algo sem verificar se já está disponível.
- Registre para cada Feature seu objetivo, requisitos/regras relacionados, escopo, critérios de aceite e dependências.
- Divida em Tasks somente quando isso ajudar a organizar e validar o trabalho. Cada Task deve ter escopo, dependências e critérios de conclusão claros.
- Trabalhe em Tasks pequenas e verificáveis. Ao concluir cada uma, execute os testes pertinentes, registre evidências e atualize seu estado.
- Uma Task `DONE` não torna a Feature `DONE`. A Feature exige todas as Tasks concluídas, validação integrada dos critérios de aceite, testes de jornada/regressão aplicáveis e documentação atualizada.
- Testes unitários/integração são definidos por Task conforme o comportamento alterado. E2E é aplicado à Feature/jornada completa quando pertinente; não se exige um E2E exclusivo para cada Task técnica.
- Use os estados `PLANNED`, `IN_PROGRESS`, `IN_REVIEW`, `BLOCKED` e `DONE` para ambos os níveis. Registre impedimentos, itens N/A e justificativas.
- Não marque como `DONE` algo parcialmente implementado, não integrado ou sem validação aplicável executada.

Os modelos oficiais de registro de Feature e Task estão em [docs/implementation/README.md](./implementation/README.md).

## 9. Critérios para concluir um fluxo

Considere um fluxo concluído somente quando os itens aplicáveis forem atendidos:

- [ ] Requisitos e regras de negócio implementados.
- [ ] Cenários de sucesso, erro e exceção tratados.
- [ ] Autorização e validações verificadas.
- [ ] Persistência e integrações funcionando conforme esperado.
- [ ] Testes relevantes criados e executados.
- [ ] Formatação, lint, typecheck e build validados, quando disponíveis.
- [ ] Regressões relevantes verificadas.
- [ ] Documentação revisada e atualizada.
- [ ] Registro de implementação atualizado, quando aplicável.
- [ ] Pendências e limitações explicitamente comunicadas.

Se algum critério não puder ser atendido, classifique o fluxo como parcial ou bloqueado e explique o que falta. Não declare conclusão integral.

## 10. Comunicação e integridade do repositório

Ao apresentar o resultado de uma tarefa, informe de forma objetiva:

1. O que foi resolvido e como funciona.
2. Arquivos criados ou alterados.
3. Decisões técnicas relevantes.
4. Testes e verificações executados, com resultados reais.
5. Documentação atualizada.
6. Pendências ou limitações.

Além disso:

- Não faça commits, publicação, deploy ou operações irreversíveis sem autorização explícita.
- Não introduza segredos, tokens ou dados pessoais.
- Não remova ou sobrescreva código sem analisar impactos.
- Não altere arquivos alheios à tarefa sem justificativa.
- Não oculte falhas de testes ou problemas conhecidos.
- Confirme o resultado no repositório antes de afirmar que uma alteração foi realizada.

## Princípio fundamental

**Uma implementação só está concluída quando está funcional, integrada, validada, testada e documentada.** Priorize atender integralmente ao desafio com soluções claras e proporcionais à necessidade.

## 8. Testes E2E devem refletir o comportamento observável

Os testes de navegador devem validar o fluxo real apresentado ao usuário, e não detalhes transitórios de uma implementação anterior.

- Após login, aguarde a navegação efetiva (waitForURL) e valide o destino e o conteúdo correspondente ao papel autenticado. Não dependa de telas intermediárias de sucesso quando o produto redireciona diretamente.
- Para CLIENT e PROVIDER, valide a experiência correspondente em /requests; para outros papéis, siga o destino explicitamente definido pelos requisitos e guards.
- Após logout, valide a rota /login e os elementos realmente renderizados do formulário (por exemplo, heading e campos acessíveis). Não presuma que haverá links para login dentro da própria página de login.
- Prefira seletores acessíveis por papel, nome e label (getByRole, getByLabel) e texto estável visível ao usuário. Evite seletores estruturais frágeis quando houver alternativa acessível.
- Helpers compartilhados de cadastro/login devem receber ou conhecer o papel da conta e validar o destino correto. Quando uma mudança de UX alterar um fluxo comum, procure todas as suítes E2E que reutilizam esse fluxo, não apenas a suíte da feature alterada.
- Não remova uma asserção apenas para fazer o teste passar: substitua-a por uma verificação equivalente ou mais forte do comportamento esperado.
- Ao investigar falha E2E, use o primeiro erro/assertion e os artefatos Playwright (trace, screenshot e vídeo quando disponíveis). Erros SQL de constraints esperados em testes negativos não devem ser confundidos automaticamente com a causa da falha do teste.

## 9. Validação de CI por evento e SHA

- Diferencie os jobs executados em push daqueles executados em pull_request. Uma etapa condicionada a push pode aparecer como skipped na execução da PR sem indicar falha; a verificação obrigatória da PR continua sendo o job completo de qualidade.
- Confirme que os padrões de branch usados pela equipe (por exemplo, feat/** e fix/**) estão contemplados nos gatilhos de push quando houver automações específicas para esses eventos.
- A aprovação só pode ser atribuída ao SHA exato mais recente da PR. Execuções antigas, pendentes, bloqueadas por aprovação ou com etapas ignoradas não comprovam a validação final.
- Nunca enfraqueça os checks, remova etapas ou altere os critérios para contornar uma falha. Corrija o código/teste ou a configuração responsável e aguarde uma nova execução.
