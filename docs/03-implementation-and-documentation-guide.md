# Guia de Implementação e Check-in

> Status: diretriz do projeto

## 1. Objetivo

Este guia define o ciclo obrigatório para implementar, testar, revisar e registrar cada funcionalidade. Código escrito, isoladamente, não significa que uma entrega esteja concluída.

## 2. Documentação oficial

| Documento | Responsabilidade |
|---|---|
| [Definição do Produto](./01-product-definition.md) | Visão, escopo do MVP e critérios de sucesso. |
| [Requisitos Funcionais](./02-functional-requirements.md) | Regras de negócio, atores, permissões e comportamentos. |
| Este guia | Processo de implementação, checklist e check-in. |
| [Arquitetura](./04-architecture.md) | Módulos, responsabilidades, integrações, fluxos e fronteiras. |
| [Design System](./05-design-system.md) | Tokens, componentes, estados, responsividade e acessibilidade. |
| [Padrões da API](./06-api-guidelines.md) | Contratos HTTP, autenticação, autorização, validação e erros. |
| [Modelo de Dados](./07-data-model.md) | Entidades, relacionamentos, integridade e persistência. |
| [Testes e CI](./08-testing-and-ci.md) | Testes, regressão, qualidade local e GitHub Actions. |
| [Ambiente e Operação](./09-environment-and-operations.md) | Variáveis, Docker Compose, execução e troubleshooting. |
| [Segurança](./10-security.md) | Controles de segurança, privacidade e auditoria. |
| [ADRs](./adr/README.md) | Registro de decisões técnicas e arquiteturais. |
| [Check-ins](./implementation/README.md) | Modelo de registro de cada entrega. |
| Guia do Usuário | Manual final em linguagem simples, elaborado após validar o produto entregue. |

Documentos especializados poderão ser separados em arquivos menores, mantendo uma fonte oficial por assunto.

## 3. Aprovação de mudanças em regras de negócio

Nenhuma alteração de código que possa modificar ou afetar regras de negócio pode ser implementada sem informar previamente o responsável pelo projeto e obter sua aprovação explícita.

Antes de codificar, descreva a regra atual, o comportamento proposto, os impactos e os cenários afetados. Aguarde aprovação. Se um impacto não previsto aparecer durante a implementação, interrompa a parte afetada e solicite nova aprovação. Quando houver dúvida, considere que a regra pode ser afetada.

A exigência vale também para correções que alterem comportamento observável. Refatorações que preservem o comportamento podem seguir o escopo aprovado, desde que a equivalência seja validada. Consulte também as [Diretrizes de Desenvolvimento](./11-development-guidelines.md).

## 4. Ciclo obrigatório de implementação

1. **Especificar:** identificar requisitos, regras, atores, permissões, estados e critérios de aceite.
2. **Planejar:** mapear dependências e impactos em API, interface, banco de dados, integrações e documentação.
3. **Implementar:** desenvolver em unidades pequenas, respeitando arquitetura e Design System.
4. **Testar unitariamente:** validar regras, funções, serviços e componentes isolados relevantes.
5. **Testar integração:** validar módulos em conjunto, persistência, API, autorização e integrações externas.
6. **Testar E2E:** validar jornadas completas e resultados observáveis por cada perfil.
7. **Cobrir exceções:** verificar entradas inválidas, falta de permissão, estados incompatíveis, falhas externas, duplicidade, concorrência, expiração e recuperação, conforme aplicável.
8. **Revisar:** verificar qualidade, segurança, consistência, acessibilidade e aderência aos documentos.
9. **Documentar:** atualizar requisitos, arquitetura, API, Design System ou guias afetados.
10. **Fazer check-in:** registrar cenários, testes executados, resultados e evidências. Só então marcar a entrega como concluída.


## 4.1. Organização do trabalho: Feature e Task

O trabalho será organizado em dois níveis, sem exigir a criação de registros excessivos:

- **Feature:** entrega funcional identificável pelo usuário ou pelo domínio, vinculada aos requisitos e às regras de negócio que atende. Possui objetivo, escopo, critérios de aceite e validação integrada.
- **Task:** unidade menor e executável de trabalho necessária para construir, ajustar, testar ou documentar uma Feature. Cada Task possui objetivo, escopo delimitado, dependências e critérios de conclusão próprios.

Uma Feature pode ser dividida em Tasks por camada técnica ou etapa, desde que cada divisão produza trabalho verificável. Tasks não devem duplicar a mesma entrega nem fragmentar artificialmente mudanças pequenas. Correções pequenas e independentes podem ser registradas diretamente como uma entrega, sem criar uma Feature apenas por formalidade.

### Fluxo de execução

1. Registrar a Feature, seus requisitos, regras, critérios de aceite e dependências.
2. Verificar o estado atual do repositório e identificar funcionalidades, estruturas e testes já existentes antes de criar Tasks ou implementar.
3. Dividir a Feature em Tasks ordenadas por dependência, quando isso trouxer clareza.
4. Implementar uma Task por vez, respeitando seu escopo e os critérios aprovados.
5. Criar ou atualizar e executar os testes pertinentes à Task.
6. Registrar resultado, evidências, documentação e pendências; só então marcar a Task como `DONE`.
7. Após todas as Tasks, validar a Feature integrada contra seus critérios de aceite, executar testes de jornada/regressão aplicáveis e atualizar seu registro.
8. Marcar a Feature como `DONE` somente quando todos os critérios de conclusão da Feature forem atendidos.

### Estados e critérios

Feature e Task utilizam os estados `PLANNED`, `IN_PROGRESS`, `IN_REVIEW`, `BLOCKED` e `DONE`.

- Uma **Task** pode ser `DONE` quando seu escopo e critérios próprios foram atendidos, os testes aplicáveis foram executados, o resultado foi revisado e a documentação/evidência pertinente foi registrada. Dependências bloqueadas ou critérios não atendidos impedem a conclusão.
- Uma **Feature** só pode ser `DONE` quando todas as Tasks vinculadas estiverem `DONE` (ou quando não houver divisão em Tasks), os critérios de aceite da Feature forem validados no conjunto integrado, as regressões relevantes forem verificadas e a documentação estiver atualizada.
- `IN_REVIEW` indica que a implementação está pronta para revisão/validação, não que esteja entregue.
- `BLOCKED` deve identificar o impedimento e o que falta para retomar.
- Itens não aplicáveis devem ser registrados como N/A com justificativa. Não se deve presumir aprovação de teste não executado.

A validação deve ser proporcional ao escopo: testes unitários e/ou de integração acompanham cada Task conforme o comportamento e o risco alterados. Testes E2E validam jornadas completas no nível da Feature ou fluxo integrado quando aplicáveis; não é obrigatório criar um E2E exclusivo para toda Task técnica pequena. Um teste pode cobrir mais de uma Task, desde que a rastreabilidade deixe claro quais comportamentos ele valida.

## 5. Checklist obrigatório por entrega

### Identificação e planejamento
- [ ] ID/nome e objetivo da entrega.
- [ ] Requisitos e regras de negócio relacionados.
- [ ] Atores e permissões envolvidos.
- [ ] Critérios de aceite definidos.
- [ ] Dependências e impactos identificados.

### Implementação
- [ ] Backend implementado, quando aplicável.
- [ ] Frontend implementado, quando aplicável.
- [ ] Persistência, migrações e integridade verificadas, quando aplicável.
- [ ] Autenticação e autorização validadas no servidor.
- [ ] Validação de entradas e tratamento de erros.
- [ ] Logs e auditoria, quando necessários.
- [ ] Integrações externas protegidas por configuração segura.
- [ ] Interface aderente ao Design System e responsiva, quando aplicável.

### Cenários e testes
- [ ] Cenário principal de sucesso.
- [ ] Cenários alternativos.
- [ ] Entradas inválidas e limites.
- [ ] Usuário não autenticado ou sem permissão.
- [ ] Estados e transições não permitidos.
- [ ] Falhas externas e recuperação, quando aplicável.
- [ ] Duplicidade, idempotência e concorrência, quando aplicável.
- [ ] Testes unitários criados/atualizados e executados.
- [ ] Testes de integração criados/atualizados e executados.
- [ ] Testes E2E criados/atualizados e executados.
- [ ] Resultados registrados, incluindo falhas conhecidas.
- [ ] Evidências de execução referenciadas.

### Revisão e conclusão
- [ ] Critérios de aceite atendidos.
- [ ] Sem regressões conhecidas nos fluxos relacionados.
- [ ] Documentação atualizada.
- [ ] Revisão de segurança e privacidade realizada conforme o risco.
- [ ] Limitações conhecidas registradas.
- [ ] Check-in preenchido e entrega aprovada.

Itens não aplicáveis devem ser marcados como **N/A**, com justificativa. Nenhum teste pode ser marcado como aprovado sem ter sido executado.

## 6. Matriz de rastreabilidade dos cenários

Cada cenário deverá estar ligado a um requisito e a uma entrega, registrando:

| Campo | Conteúdo |
|---|---|
| ID do cenário | Identificador único |
| Requisito | RF ou regra de negócio |
| Funcionalidade | Entrega coberta |
| Perfil | Ator utilizado |
| Pré-condições | Estado inicial e dados |
| Ação | Operação executada |
| Resultado esperado | Comportamento verificável |
| Tipo | Unitário, integração ou E2E |
| Resultado | Aprovado, reprovado ou bloqueado |
| Evidência | Relatório ou referência da execução |

A cobertura deve contemplar sucesso, alternativas, erros, permissões e transições relevantes. Percentual de linhas cobertas não substitui validação dos comportamentos e regras do produto.

## 7. Regras de qualidade

- Regras críticas de negócio devem possuir testes determinísticos.
- Operações financeiras devem testar valores, arredondamento, idempotência, duplicidade e reconciliação.
- Permissões devem ser verificadas no backend e cobertas por testes.
- Webhooks devem validar autenticidade conforme os recursos do gateway e tratar reenvios sem duplicar efeitos.
- Testes não podem movimentar dinheiro real nem depender de credenciais de produção.
- Testes E2E devem usar ambiente controlado e dados previsíveis.
- Segredos e dados financeiros sensíveis não podem aparecer em logs, fixtures ou documentação.
- Falhas conhecidas e limitações devem constar no check-in.

### 7.1. Diretrizes específicas para o Juntos Se Faz Gateway Staging

A integração utilizará a API v1 do Juntos Se Faz exclusivamente em Staging.

- Base URL: `https://www.juntosefaz.com.br/gateway/api/v1`.
- Autenticação: `Authorization: Bearer <token>`.
- Variável de ambiente do backend: `JUNTOS_SE_FAZ_API_TOKEN`.
- Recurso inicial: `POST /payments`; consultas e ações deverão ser usadas considerando seu comportamento demonstrativo documentado.
- Limite publicado: 120 requisições por minuto por IP.
- Todas as chamadas deverão usar dados fictícios e tratar erros HTTP, timeout e respostas inválidas.
- O token nunca poderá ser incluído em código, frontend, commits, logs, fixtures ou documentação.
- A API Staging não persiste os recursos. O banco da aplicação deverá manter seu próprio histórico de pagamentos e tentativas.
- Respostas com `environment: "staging"` e `simulated: true` deverão permanecer identificadas como simulações.
- Estados e ações simulados não comprovam pagamento real nem validam as regras de transição do domínio; essas regras deverão ser testadas na aplicação.
- A existência de um recurso `webhooks` não comprova entrega automática de eventos, assinatura ou retry. Não registrar webhook do gateway como funcional sem evidência de entrega externa.
- Recursos de reembolso no Staging são simulados e não comprovam estorno financeiro.

A evidência de integração deverá incluir requisições e respostas sanitizadas, status HTTP, cenário executado e resultado. Nenhum segredo deverá aparecer nas evidências. O relatório final deverá distinguir claramente integração HTTP autenticada em Staging de processamento financeiro real.

### 7.2. Verificações locais de qualidade

Quando o responsável ou colaborador executar o projeto localmente, utilizar os scripts reais dos manifests e as versões declaradas no repositório. Para o workspace atual, os comandos principais incluem `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` e `pnpm check`. A execução local é uma evidência válida, mas deve registrar ambiente, comando, resultado e limitações. Não executar `format` para mascarar falhas sem revisar o diff; `format:check` deve ser não destrutivo.

A execução local pelo responsável não é pré-requisito para que o assistente trabalhe diretamente no GitHub. Quando o assistente não dispuser de terminal/runtime do projeto, deve declarar essa limitação e usar a CI oficial como validação executável, sem alegar que executou comandos localmente.

### 7.3. GitHub Actions, Pull Requests e proteção contra regressões

O fluxo padrão de entrega utiliza branches remotas de curta duração e Pull Requests direcionadas à `main`. O workflow atual em `.github/workflows/ci.yml` é acionado em Pull Requests para `main` e em push na `main`; push isolado em outra branch não garante execução.

A PR deve:
- Descrever objetivo, escopo, requisitos, decisões relevantes e riscos.
- Resumir arquivos e comportamentos alterados.
- Informar testes adicionados/atualizados e verificações realmente executadas.
- Identificar verificações não executadas, bloqueadas ou N/A.
- Vincular o registro da Feature/Task e a documentação pertinente.

Antes do merge, conferir que a CI executou no SHA atual da PR e que todas as etapas obrigatórias aplicáveis passaram. Se a PR receber novos commits, validar novamente o SHA mais recente. CI pendente, cancelada, ausente, sem jobs ou com etapas necessárias ignoradas não está aprovada. Após o merge, registrar SHA integrado e verificar a CI disparada na `main`.

Não criar ou alterar workflow com comandos presumidos. Preserve instalação frozen, versões oficiais, migrações, geração do Prisma Client e testes reais. Testes contra o gateway Staging não devem ser requisito de cada PR; a suíte padrão deve ser determinística e não depender da disponibilidade externa.

Todo bug corrigido deverá incluir teste de regressão quando aplicável. Nenhuma alteração será considerada validada apenas porque o workflow foi criado: é necessário observar sua execução concluída no commit pertinente.

## 8. Registro de check-in

Cada funcionalidade ou conjunto coeso de mudanças deverá possuir um registro em `docs/implementation/`. O registro conterá identificação, requisitos relacionados, resumo técnico, cenários cobertos, testes executados, resultados, evidências, limitações e estado.

Estados permitidos: `PLANNED`, `IN_PROGRESS`, `IN_REVIEW`, `BLOCKED` e `DONE`. O estado `DONE` só poderá ser utilizado quando todos os critérios aplicáveis estiverem preenchidos e validados.

## 9. Quando atualizar cada documento

- Mudança estrutural ou de integração: Arquitetura e decisões arquiteturais.
- Mudança de endpoint/contrato: Documentação da API.
- Mudança visual ou de componente: Design System.
- Mudança de regra: Requisitos Funcionais.
- Novo cenário ou mudança de comportamento: Matriz de Testes e check-in.
- Mudança de configuração/execução: Guia de Ambiente e Operação.

As atualizações documentais devem ocorrer no mesmo ciclo da implementação correspondente.

## 10. Guia do Usuário

O Guia do Usuário será elaborado ao final, após implementação e validação dos fluxos do MVP. Deve explicar tarefas por perfil, interpretação de estados e mensagens, situações comuns e orientações de suporte em linguagem simples. Não deve descrever funcionalidades indisponíveis na versão entregue.

A versão inicial do guia está em `docs/13-user-guide.md`; ela registra os fluxos efetivamente validados e as limitações conhecidas desta versão.
