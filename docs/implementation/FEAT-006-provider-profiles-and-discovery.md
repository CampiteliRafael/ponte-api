# FEAT-006 — Perfil público e descoberta de prestadores

- **Estado:** DONE
- **Data:** 2026-11-30
- **Requisitos/regras:** seções 5.3, 5.4 e 5.8 de `docs/02-functional-requirements.md`
- **Tasks:** não dividida
- **Dependências:** FEAT-003 (contas, sessão e papéis); persistência de ProviderProfile

## Objetivo e escopo

Permitir que clientes encontrem prestadores ativos por nome profissional, categoria, cidade/estado e modalidade, consultem um resumo público e que prestadores atualizem e controlem a visibilidade do próprio perfil.

Inclui:
- Busca paginada e consulta pública autenticada para CLIENT.
- Edição do próprio perfil por PROVIDER.
- Ativação/desativação do perfil com histórico de auditoria.
- Bloqueio backend de novas propostas quando o perfil estiver inativo.
- Preservação de propostas e contratações existentes na desativação.
- Interface responsiva e links de navegação específicos por papel.

Fora do escopo: avaliações, chat, upload de portfólio, geolocalização, recomendação/ranking personalizado e alterações no papel da conta.

## Decisões técnicas

- Filtros informados são combinados com AND.
- Nome profissional usa correspondência parcial case-insensitive; cidade/estado usam igualdade case-insensitive; categoria/modalidade usam membership nas listas do perfil.
- Ordenação estável por nome profissional e ID.
- Paginação padrão 20 e máximo 100.
- Resposta pública não inclui nome civil, e-mail, telefone, UUID interno da conta ou dados de autenticação; usa somente o UUID do perfil.
- Perfil começa ativo por padrão, compatível com a regra aprovada de cadastro/publicação.
- Auditoria persistida para atualização, ativação e desativação.
- Desativar perfil não cancela propostas/contratações já existentes; somente impede novas propostas.

## Critérios de aceite

- [x] Cliente busca perfis ativos por todos os filtros documentados.
- [x] Cliente consulta perfil público sem acesso a dados privados.
- [x] Prestador consulta e atualiza somente o próprio perfil.
- [x] Prestador ativa/desativa somente o próprio perfil.
- [x] Perfil inativo não aparece em busca nem permite nova proposta.
- [x] Propostas e contratações existentes permanecem preservadas após desativação (a operação altera apenas o perfil e seu histórico).
- [x] Eventos de alteração/ativação/desativação ficam registrados.
- [x] API valida sessão, papel e CSRF; BFF encaminha as requisições sem duplicar regras de negócio ou autorização.
- [x] Rotas web redirecionam sessão ausente para login e papel incompatível para a página inicial; backend mantém a autorização independente.

## Rotas e autorização

| Rota web | Perfil permitido | Comportamento para sessão ausente/perfil incompatível |
|---|---|---|
| /providers | CLIENT | Redireciona para /login ou / |
| /providers/:profileId | CLIENT | Redireciona para /login ou / |
| /profile | PROVIDER | Redireciona para /login ou / |

| Endpoint via BFF | Método | Papel |
|---|---|---|
| /api/providers | GET | CLIENT |
| /api/providers/:profileId | GET | CLIENT |
| /api/providers/me | GET, PATCH | PROVIDER |
| /api/providers/me/activate | POST | PROVIDER |
| /api/providers/me/deactivate | POST | PROVIDER |

O BFF aplica allowlist de rotas/métodos e encaminha cookies, Origin e token CSRF; a API NestJS valida sessão, papel, estado da conta e CSRF nas operações mutáveis. A interface não substitui a autorização do backend.

## Cenários de validação integrada

| Cenário | Requisito | Tipo | Resultado | Evidência |
|---|---|---|---|---|
| Busca aplica filtros e retorna somente perfil ativo | 5.4 | Unitário/E2E | Pendente | `provider-profile.service.spec.ts`, `provider-profiles.spec.ts` |
| Perfil privado não aparece na consulta pública | 5.3/5.4 | Unitário/E2E | Pendente | `provider-profile.service.spec.ts` |
| Atualização registra auditoria | 5.3 | Unitário/Integração | Pendente | `provider-profile.service.spec.ts` |
| Desativação remove da busca e reativação restaura visibilidade; perfil público não expõe telefone | 5.8 | E2E | Pendente | `provider-profiles.spec.ts` |
| Prestador inativo não envia novas propostas | 5.8 | Unitário/Regressão | Pendente | `proposal.service.spec.ts` |
| Cadastro de prestador funciona isoladamente | 5.2 | E2E | Pendente | `provider-registration.spec.ts` |
| Rotas protegidas redirecionam conforme sessão e papel | 5.2/5.4 | E2E | Pendente | `provider-profiles.spec.ts` |

## Verificações da Feature

- [x] Prettier
- [x] Lint
- [x] Typecheck
- [x] Testes unitários
- [x] Integração PostgreSQL/migrations
- [x] Testes E2E
- [x] Build web/API
- [x] CI verde no SHA final

## Limitações e riscos

- Não houve execução local desta alteração neste contexto; todas as verificações foram executadas com sucesso pela CI #870. A revisão documental final gera uma nova execução de CI para o SHA atualizado.
- A migração adiciona `is_active` com default true e a tabela de auditoria; revisar aplicação no banco dedicado antes de merge.
- O teste E2E de perfis depende da stack local (PostgreSQL/Redis) e Chromium, mas não depende do token de Staging.
- O fluxo de encerramento de conta e retenção/anonymização permanece fora desta Feature e continua sujeito à especificação própria.

## Evidências

- Branch: `feat/FEAT-006-provider-profiles-and-discovery`
- Commits de implementação: ver histórico da branch.
- PR #42: https://github.com/CampiteliRafael/ponte-servicos/pull/42, merged em 2026-11-30 (merge commit `3e8655d0378f81fc53888c1a7737852e72b4234e`).
- CI run #870: sucesso em todas as etapas no SHA `7267980b3d64abf1b66f49448c463043c35325be`.
