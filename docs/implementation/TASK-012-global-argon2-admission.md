# TASK-012 — Admissão global de verificações Argon2id

- **Estado:** DONE
- **Feature:** FEAT-003 — Autenticação, sessão e proteção contra abuso
- **Base da implementação:** e6e3a7c0193e1d63a9535e2e786e966fb30c0eca
- **Branch de implementação:** feat/TASK-012-global-argon2-admission
- **Branches de correção:** fix/TASK-012-post-merge-typecheck; fix/TASK-012-pg-query-typing-timeout
- **Decisões:** ADR-0012, ADR-0013, ADR-0016 e ADR-0017

## Objetivo

Aplicar o limite aprovado de quatro verificações Argon2id simultâneas, oito requisições aguardando admissão e espera máxima de dois segundos, globalmente entre todas as instâncias da API.

## Escopo implementado

- Serviço Argon2AdmissionService usando locks consultivos de sessão PostgreSQL para quatro slots globais de execução e oito slots globais de espera.
- O `AbortSignal` cancela requisições antes da admissão ou enquanto aguardam slot, liberando lock de fila e conexão; uma operação Argon2 nativa já iniciada não pode ser interrompida.
- Recusa genérica quando não há slot de espera ou quando o prazo de admissão expira.
- Liberação dos locks em finally; o PostgreSQL libera locks de sessão quando a conexão é encerrada.
- Pool dedicado limitado a doze conexões verificadas por processo e fail-closed em erros de persistência/coordenação.
- Integração do gate ao método de verificação de senha de PasswordHasherService.
- Testes unitários para admissão imediata, fila, saturação, liberação após falha, falha de conexão/consulta PostgreSQL e encerramento do pool.
- Teste de integração PostgreSQL com quatro instâncias independentes do serviço e pools separados, verificando quatro slots ativos, oito slots de espera e rejeição da 13ª requisição.
- Teste de integração para timeout da fila após dois segundos.
- Asserções de integração para confirmar a liberação de todos os locks após conclusão das operações e liberação do slot de fila após timeout.

## Correção de compatibilidade TypeScript

A validação local informada pelo responsável encontrou incompatibilidade na chamada PoolClient.query:

- O objeto QueryConfig não aceita query_timeout na versão instalada de @types/pg.
- A forma de chamada por objeto também não produzia a tipagem esperada de QueryResult, causando erro ao acessar result.rows.

A correção substitui a chamada por objeto pela sobrecarga tipada client.query<{ locked: boolean }>(sql, values). O timeout por consulta passa a ser aplicado por Promise.race; se excedido, o fluxo falha de forma fechada e descarta a conexão para interromper a consulta pendente. A mesma proteção é aplicada à liberação dos locks. O limite de espera da fila permanece em dois segundos.

Foi acrescentada asserção de regressão para garantir que a consulta seja chamada pela sobrecarga SQL + parâmetros, mantendo os valores parametrizados.

## Fora do escopo

- Implementação do login/endpoint de autenticação.
- Atraso progressivo do ADR-0016 e limite de respostas aguardando esse atraso.
- Contadores progressivos, HMAC, alertas, cadastro, recuperação e sessões.
- Política de admissão para hashing de novas senhas, verificação de e-mail ou recuperação.
- Teste de carga e calibração no runtime oficial: BLOQUEADO até existir ambiente representativo com CPU/memória e perfil de tráfego definidos.

## Arquivos alterados

- apps/api/src/auth/argon2-admission.service.ts
- apps/api/src/auth/argon2-admission.service.spec.ts
- apps/api/src/auth/argon2-admission.integration.spec.ts
- docs/08-testing-and-ci.md
- docs/implementation/TASK-012-global-argon2-admission.md
- docs/implementation/FEAT-003-authentication-and-progressive-throttling.md

## Validação

- Inspeção remota do código e das dependências: realizada.
- Typecheck local pelo responsável: REPROVADO antes da correção, com erros TS2769 e TS2339 relatados nesta tarefa.
- CI #167 da PR #15, SHA `4c0003e435c96fbfc78e6d4862d29981d90f62c1`: APROVADO — instalação frozen, migrations, geração Prisma, formatação, lint, typecheck, 38 testes em 10 arquivos e build. [Execução](https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46307018482).
- CI #171 da PR #15, SHA `b29693a536f811f9a451ceae505ab9a0dae487ca`: APROVADO. [Execução](https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46307138695).
- PR #15 integrada pelo commit `56dd2d54f1f7e3bf80b09b930d4326c869d73da7`; CI da main #46307177812 APROVADA.
- PR #16 integrada pelo commit `42fb6151ec880c6bc4d89eca33b8bc44e2343814`; a CI #46307283369 falhou somente em formatação. Correção no commit `87168926a0b385e16e59b52e38ddabd2d90bebce`; CI da main #46307471756 APROVADA.
- Testes de integração PostgreSQL para concorrência entre instâncias/pools independentes, capacidade de fila, timeout de dois segundos e liberação dos locks: APROVADOS nas CI #185 (PR #18) e #189 (PR #19).
- Execução local de `pnpm check` após integrar as PRs #14–#19: APROVADA conforme informado pelo responsável em 2026-11-29; o responsável confirmou que todas as verificações locais passaram.
- CI da main #186, SHA `4c76feec67829f0fdf4b88560dafd6f3760f4fa0`: APROVADA após merge da PR #18.
- PR #18 integrada pelo commit `4c76feec67829f0fdf4b88560dafd6f3760f4fa0`.
- Teste de carga no runtime oficial: BLOQUEADO, permanece obrigatório antes de produção; não impede a conclusão desta Task de implementação e integração.
- Cancelamento de espera Argon2, prevenção de sessão órfã e regressão de abort no atraso progressivo: aprovados na CI #392 (`46338549342`).
- Execução #46306892186: REPROVADA nos testes (37 aprovados, 1 falhou); correção do mock registrada na branch de follow-up.

## Critérios de aceite

- [x] No máximo quatro operações Argon2id verificadoras simultâneas entre instâncias/pools independentes (CI #185).
- [x] Cancelamento de requisições aguardando admissão e liberação do lock global de fila (CI #392).
- [x] Login abortado durante verificação não cria sessão; abort durante persistência de sucesso revoga a sessão recém-criada (CI #392).
- [x] No máximo oito requisições aguardando admissão global (CI #185).
- [x] Espera máxima de dois segundos, validada com PostgreSQL real (CI #185).
- [x] Saturação/erro do PostgreSQL falha de forma fechada e genérica (testes unitários da PR #19 e CI #189).
- [x] Locks ativos e de fila são liberados nos caminhos normais de sucesso, erro da operação e timeout (testes unitários e de integração, CI #185/#189).
- [x] Conexões com falha de comunicação são descartadas; o PostgreSQL libera automaticamente locks de sessão ao encerrar a conexão. A liberação automática é uma garantia do mecanismo PostgreSQL documentada no ADR-0017, não um teste de queda abrupta de conexão nesta Task.
- [x] Typecheck, testes, build e CI aprovados no SHA final da PR #19; responsável confirmou revisão/aprovação e validação local.

## Histórico

- 2026-11-29: responsável aprovou a topologia global coordenada por PostgreSQL (opção 1).
- 2026-11-29: PR #14 integrada pelo commit `c0844e61c4124326d1e898a9cd2a02b34c632c00`. A CI da PR e da main falhou no typecheck porque `query_timeout` não existe no tipo QueryConfig da versão instalada de pg; formatação e lint passaram.
- 2026-11-29: correções de tipagem, timeout, liberação de locks e formatação integradas pelas PRs #15/#16 e commit `87168926a0b385e16e59b52e38ddabd2d90bebce`. CI #167/#171 da PR #15 e CI da main #46307471756 passaram.
- PR #18 integrada pelo commit `4c76feec67829f0fdf4b88560dafd6f3760f4fa0`; CI #185 da PR e CI #186 da main aprovadas. Os cenários de slots globais, fila, rejeição da 13ª requisição e timeout de dois segundos passaram.
- PR #19 integrada pelo commit `6594e29e48325501f59d6a28538afe3bd983ecf0`; CI #189 da PR no SHA `9249bcdfcb06fe830ebb1efa4f0149d96073a0b8` e CI #190 da main no SHA `6594e29e48325501f59d6a28538afe3bd983ecf0` APROVADAS. O responsável confirmou `pnpm check` local aprovado após integrar as PRs.
- BLOQUEADO: teste de carga, benchmark de memória/CPU e calibração no runtime oficial exigem ambiente representativo; não são inferidos a partir da CI.


## Complemento de validação — integração PostgreSQL

- 2026-11-29: criada suíte de integração que utiliza quatro instâncias independentes de Argon2AdmissionService, cada uma com seu próprio pool PostgreSQL, compartilhando somente o banco de coordenação.
- O primeiro cenário mantém quatro operações ativas, aguarda a ocupação dos oito slots de fila, confirma a rejeição genérica de uma 13ª requisição e verifica o limite máximo de quatro operações em execução.
- O segundo cenário mantém os quatro slots ativos ocupados e verifica a recusa de uma requisição enfileirada após o prazo de dois segundos.
- Os testes usam exclusivamente `DATABASE_URL_TEST`, validam que ela é distinta de `DATABASE_URL` e não criam tabelas ou migrations.
- CI #185 da PR #18 aprovou os dois cenários PostgreSQL com banco real e quatro instâncias/pools independentes. CI #186 da main também passou. A PR #19 amplia os testes para falhas de conexão/consulta e liberação explícita dos locks.


- Complemento: testes unitários adicionais cobrem falha ao obter conexão PostgreSQL e erro durante aquisição do lock, verificando erro genérico e descarte da conexão.


## Follow-up de regressão — PR #19

- Branch: `test/TASK-012-fail-closed-lock-release`.
- Adiciona testes unitários para falha ao obter conexão PostgreSQL e erro durante aquisição do lock, garantindo erro genérico e descarte da conexão.
- Adiciona asserções de integração para confirmar liberação de todos os locks após conclusão e liberação do slot de fila após timeout.
- Documentação sincronizada com a CI #185 da PR #18 e a CI #186 da main.
- Estado: DONE; PR #19 integrada, CI da PR e da main aprovadas, e validação local confirmada pelo responsável.


## Encerramento — 2026-11-29

- PR #19: [test(auth): strengthen Argon2 admission fail-closed coverage](https://github.com/CampiteliRafael/ponte-servicos/pull/19), merge commit `6594e29e48325501f59d6a28538afe3bd983ecf0`.
- CI da PR #19: [execução #189](https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46309457884), SHA `9249bcdfcb06fe830ebb1efa4f0149d96073a0b8`, APROVADA.
- CI da main: [execução #190](https://github.com/CampiteliRafael/ponte-servicos/actions/runs/46309503128), SHA `6594e29e48325501f59d6a28538afe3bd983ecf0`, APROVADA; instalação frozen, migrations, Prisma Client, formatação, lint, typecheck, testes e build concluídos.
- Validação local completa `pnpm check`: APROVADA conforme confirmação do responsável após atualização do projeto local.
- A TASK-012 está concluída para o escopo de implementação e testes automatizados. Teste de carga, benchmark de memória/CPU e calibração no runtime oficial continuam como requisito pré-produção e não são declarados concluídos.
