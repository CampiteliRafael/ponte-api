# Segurança e Privacidade

> Status: requisitos e controles esperados. A conformidade só poderá ser declarada após implementação e testes.

## 1. Princípios

- Menor privilégio.
- Defesa em profundidade.
- Validação no servidor.
- Segredos fora do código.
- Coleta mínima de dados pessoais.
- Mensagens de erro sem detalhes internos.
- Auditoria de operações críticas.
- Segurança testada continuamente.

## 2. Identidade e acesso

Estratégia geral aprovada: cadastro e login por e-mail e senha, com sessão identificada por cookie `HttpOnly`, `SameSite=Lax`, `Path=/`, sem atributo `Domain` e com `Secure` habilitado em produção/HTTPS (desabilitado somente no desenvolvimento local por HTTP). O Next.js fornece as interfaces; o NestJS autentica, valida sessões e aplica autorização no backend.

Os registros de sessão são persistidos no PostgreSQL e gerenciados pelo NestJS, com acesso à persistência integrado ao Prisma. O navegador acessa somente a API web same-origin do Next.js por um BFF/Proxy; esse encaminhamento não transfere ao BFF a autoridade de autenticação ou autorização, que permanece no NestJS. Redis será reservado às filas BullMQ, não ao armazenamento de sessões. A política aprovada é expirar sessões após 30 minutos de inatividade, com duração máxima absoluta de 24 horas desde a criação; atividade válida renova somente o prazo de inatividade.

### Verificação de e-mail e recuperação de senha

Por decisão explícita do responsável, ambos os fluxos permanecem desativados e são apenas simulações nesta entrega:

- Não gerar tokens nem links, nem disponibilizá-los em ambiente local, logs, respostas ou ferramentas de depuração.
- Não implementar endpoints de emissão, reenvio ou confirmação de verificação de e-mail.
- Não implementar endpoints de recuperação/redefinição de senha.
- Não enviar e-mails ou integrar provedores externos.
- Não alterar `emailVerifiedAt` nem a senha por essas jornadas.
- Contas com `emailVerifiedAt = null` podem autenticar e utilizar normalmente a plataforma, respeitadas as permissões do papel e o estado administrativo da conta.

A tabela técnica de tokens existente não é utilizada por essas jornadas nesta entrega.

### Proteção CSRF e validação de Origin

- Cookie CSRF: `ponte_csrf`, acessível ao JavaScript.
- Cabeçalho: `X-CSRF-Token`.
- O BFF obtém o token em `GET /api/auth/csrf` e o envia em operações mutáveis.
- O middleware NestJS valida double-submit entre cookie e cabeçalho usando comparação de digest em tempo constante.
- Em rotas autenticadas, o backend valida também o hash CSRF persistido na sessão.
- `POST`, `PUT`, `PATCH` e `DELETE` exigem `Origin` exato presente em `AUTH_ALLOWED_ORIGINS`; ausência, origem desconhecida ou cabeçalhos CSRF ausentes/divergentes são rejeitados.
- Não há fallback para `Referer`. Cookies mantêm `SameSite=Lax`, `Path=/`, sem `Domain`; cookie de sessão é HttpOnly. `Secure` é obrigatório em produção/HTTPS.
- A validação de Origin permanece no NestJS mesmo com BFF; CORS não é habilitado no bootstrap da API porque o navegador não a acessa diretamente.

O cliente web e os middlewares HTTP foram implementados na branch FEAT-003; testes unitários e HTTP foram criados, mas ainda não executados.

### Sessões e BFF

O NestJS mantém autoridade de autenticação, validação de sessão, CSRF, autorização e casos de uso. O navegador acessa somente endpoints same-origin `/api/*` do Next.js. Route Handler BFF encaminha ao NestJS servidor-servidor e preserva cookies, múltiplos `Set-Cookie`, Origin, CSRF e a cadeia X-Forwarded-For somente quando `BFF_TRUSTED_INGRESS=true` e o ingresso confiável sobrescreve/anexa o IP real. A API exige `X-Internal-Api-Key`, validado em tempo constante contra `API_INTERNAL_SHARED_SECRET`; o segredo existe somente no servidor Next.js e na API, nunca no navegador ou repositório.

O BFF aplica limite de corpo de 1 MiB, timeout de 15 segundos, sem retry automático e encaminhamento seletivo de cabeçalhos. A API também limita o parser JSON a 1 MiB. Em produção, `API_INTERNAL_URL` deve usar HTTPS e a API deve permanecer em rede privada. O ingresso diante do Next.js deve sobrescrever/anexar o IP real; a API só confia no peer BFF quando listado em `TRUSTED_PROXY_CIDRS`.

A implementação está na branch FEAT-003; testes do proxy, credencial interna e integração HTTP foram adicionados, mas ainda não executados. A segmentação de rede deve ser validada no ambiente de implantação.

## 3. Dados e API

- Validar e normalizar entradas no backend.
- Aplicar limites de tamanho, paginação e frequência.
- Evitar SQL injection, XSS, CSRF e acesso indevido a objetos.
- O navegador não acessa diretamente a API; validar o Origin original encaminhado pelo BFF por allowlist explícita no NestJS. CORS não é habilitado no bootstrap da API.
- Usar HTTPS em ambientes externos.
- Não retornar stack traces ou detalhes de infraestrutura.
- Evitar exposição de dados pessoais em listagens e logs.

## 4. Credenciais do gateway

- Guardar `JUNTOS_SE_FAZ_API_TOKEN` somente no backend.
- Não enviar o token ao navegador.
- Não versionar token em `.env`, fixtures, screenshots ou documentação.
- Sanitizar cabeçalhos e corpos antes de registrar logs.
- Utilizar somente token de Staging no projeto demonstrativo.
- Se houver exposição, interromper uso e solicitar rotação pelo canal oficial.

## 5. Pagamentos

- Valores monetários em centavos inteiros.
- Recalcular valores no backend; nunca confiar em totais enviados pelo frontend.
- Impedir duplicidade e processar operações críticas de forma idempotente.
- Registrar tentativas e referências técnicas.
- Não armazenar número completo de cartão, CVV ou credenciais financeiras.
- Distinguir claramente estados simulados de estados financeiros reais.
- Não considerar o retorno do navegador como confirmação.
- Não afirmar reembolso concluído sem confirmação confiável; no Staging documentado, a operação é simulada.

## 6. Auditoria e logs

Registrar ator, ação, recurso, instante e resultado para eventos relevantes. Não registrar senhas, tokens, dados completos de cartão, códigos de segurança ou conteúdo pessoal desnecessário.

Logs devem permitir diagnóstico sem revelar segredos. Definir retenção e acesso restrito.

### Administração de contas e alertas de segurança — FEAT-003

- Somente contas `ACTIVE` com papel `ADMIN` ou `SUPER_ADMIN` podem bloquear/desbloquear contas `CLIENT` e `PROVIDER`.
- Justificativa é obrigatória (1–1000 caracteres após trim) em toda operação. A alteração de estado, revogação das sessões e trilha de auditoria são persistidas na mesma transação PostgreSQL.
- Contas administrativas não podem ser alvo desses endpoints. A gestão de contas `ADMIN`/`SUPER_ADMIN` fica fora deste escopo.
- Bloqueio permanece ativo até desbloqueio explícito. Desbloqueio não reativa sessões antigas. `DEACTIVATED` permanece terminal e não é exposto por esses endpoints.
- A consulta `GET /api/v1/admin/security/alerts` exige sessão de administrador ativa, paginação limitada e filtro de prioridade. Retorna apenas metadados do alerta; digest HMAC, e-mail e IP bruto não são expostos.
- A rotina de retenção/limpeza de auditoria e alertas (180 dias) ainda precisa ser implementada e validada. Até lá, não há exclusão automática por prazo.


## 7. Uploads e conteúdo do usuário

Caso uploads sejam implementados:
- Validar tipo, tamanho e extensão real.
- Gerar nomes internos, não confiar em nomes fornecidos.
- Restringir acesso e verificar autorização.
- Impedir execução de arquivos.
- Definir retenção e exclusão.
- Proteger conteúdo exibido contra XSS e conteúdo abusivo.

## 8. Verificação

Segurança deverá ser revisada em:
- Testes de autorização por papel e propriedade.
- Testes CSRF: ausência de token, token inválido, token associado a outra sessão e origem não autorizada devem ser rejeitados. Requisições mutáveis sem `Origin` também devem ser rejeitadas.
- Testes de origem autorizada e comportamento para requisições sem Origin.
- Testes de validação e limites.
- Revisão de dependências e vulnerabilidades.
- Revisão de logs e mensagens de erro.
- Revisão de segredos e arquivos versionados.
- Testes de operações financeiras, idempotência e concorrência.

Este documento não representa certificação ou auditoria formal de segurança.

## 9. Parâmetros complementares aprovados em 2026-11-28

### Cookies e sessões
- Cookie com `HttpOnly`, `SameSite=Lax`, `Path=/` e sem atributo `Domain`.
- `Secure` habilitado em produção/HTTPS; pode ser desabilitado somente no desenvolvimento local por HTTP.
- Expiração por inatividade de 30 minutos e duração absoluta máxima de 24 horas, controladas pelo NestJS.

### Verificação de e-mail e recuperação
- Os fluxos permanecem desativados/simulados nesta entrega.
- Não gerar nem disponibilizar tokens/links, inclusive no ambiente local.
- Não criar endpoints de emissão, reenvio, confirmação ou recuperação.
- Não enviar e-mails, alterar `emailVerifiedAt` ou redefinir senhas por essas jornadas.
- Contas não verificadas podem autenticar normalmente.

### CSRF e origem
- Token CSRF associado à sessão e válido durante a sessão. Nova sessão recebe token novo; logout ou revogação invalida o token anterior.
- POST, PUT, PATCH e DELETE exigem token válido e `Origin` permitido.
- `Origin` deve corresponder a allowlist explícita por ambiente, sem curingas.
- Requisições mutáveis sem `Origin` são rejeitadas; não há fallback automático para `Referer`.

### BFF e API
- O navegador acessa somente o Next.js por `/api/*`; Route Handler BFF same-origin encaminha chamadas server-to-server ao NestJS.
- A API NestJS permanece privada na rede interna e exige `X-Internal-Api-Key`, validado em tempo constante contra `API_INTERNAL_SHARED_SECRET`.
- `API_INTERNAL_URL` e a credencial são configurações exclusivas do servidor; a mesma credencial é fornecida à API e ao Next.js. Em produção, a URL interna deve usar HTTPS.
- Encaminhar somente cookies, `Set-Cookie`, `Origin`, CSRF e conteúdo necessários; `X-Forwarded-For` só é encaminhado com `BFF_TRUSTED_INGRESS=true`, quando o ingresso diante do Next.js sobrescreve/anexa o IP real. A API só confia no peer BFF se estiver em `TRUSTED_PROXY_CIDRS`; não confiar em cabeçalhos de identidade enviados pelo cliente.
- Timeout padrão: 15 segundos; limite geral do corpo: 1 MiB no BFF e parser JSON da API. Sem retry automático. Uploads terão limites próprios.
- Rate limiting geral: 100 requisições/minuto/IP; excesso retorna HTTP 429. Rotas de autenticação e tokens mantêm limites específicos.
- Paginação: padrão de 20 e máximo de 100 registros por página, processada no backend.

### Auditoria e alertas
- Gerar alerta para 5 tentativas negadas em 5 minutos e alerta de prioridade elevada para 10 tentativas negadas em 15 minutos.
- Bloqueio/desbloqueio de conta exige ADMIN/SUPER_ADMIN ativo, alvo CLIENT/PROVIDER e justificativa obrigatória; estado, revogação de sessões e auditoria são gravados na mesma transação.
- Auditoria administrativa registra ator, alvo, ação, justificativa e instante, com retenção aprovada de 180 dias. Rotina de limpeza ainda pendente.
- A contagem é independente por usuário e por IP.
- Registrar alertas no PostgreSQL e disponibilizá-los na área administrativa, sem notificações externas no MVP.
- A política progressiva de bloqueio temporário permanece definida no ADR-0013; parâmetros numéricos de progressão que não estejam expressos nesta documentação não devem ser presumidos.

Os parâmetros acima são decisões aprovadas, não evidência de implementação ou auditoria concluída.


## 10. Política progressiva de autenticação aprovada — 2026-11-29

A política normativa, incluindo a alternativa B, está registrada no [ADR-0013](./adr/0013-progressive-auth-rate-limiting.md). Seus parâmetros são:

| Nível | Falhas no ciclo de 15 minutos | Penalidade |
|---|---:|---:|
| 1 | 5 | 1 minuto |
| 2 | 7 | 5 minutos |
| 3 | 10 | 15 minutos |
| 4 | 12 | 30 minutos |
| 5 | 15 | 60 minutos |
| 6 e seguintes | 15 por ciclo | 120 minutos |

A progressão é independente por chave de conta e IP. A penalidade ativa mais longa é considerada. A progressão só reinicia após 24 horas sem falhas; login bem-sucedido não zera o histórico. Credenciais corretas continuam elegíveis à autenticação durante penalidade automática, enquanto falhas adicionais não ampliam o prazo em andamento.

### Riscos e controles obrigatórios

- **Negação de serviço contra contas:** não rejeitar antecipadamente uma tentativa por penalidade automática de conta; verificar credenciais e permitir acesso válido, salvo restrição independente.
- **Redes compartilhadas/NAT:** penalidade de IP não deve se tornar bloqueio permanente; IPs são tratados individualmente, com normalização canônica IPv4/IPv6 aprovada no ADR-0013.
- **Ataques distribuídos:** manter controle por conta além do IP; não confiar exclusivamente em endereços de origem.
- **Falsificação de IP:** confiar em cabeçalhos Forwarded/X-Forwarded-For somente de proxies conhecidos e configurados.
- **Enumeração e vazamento:** respostas genéricas; chaves derivadas por HMAC ou mecanismo equivalente; não registrar e-mails/IPs brutos sem necessidade.
- **Concorrência:** transações/atualizações atômicas no PostgreSQL e testes sob requisições simultâneas.
- **Consumo de CPU:** dimensionar limite de admissão/concorrência para login e Argon2id independentemente da penalidade, preservando a alternativa B.
- **Eficácia da penalidade:** atraso progressivo pós-confirmação de senha inválida está aprovado no ADR-0016; credenciais válidas não recebem atraso e a cadência não altera a penalidade do ADR-0013.
- **Falha de infraestrutura:** PostgreSQL/HMAC/locks obrigatórios falham fechados. Limpeza/retention e testes de carga ainda precisam ser concluídos.

Os alertas aprovados (5 tentativas negadas em 5 minutos; 10 em 15 minutos para prioridade elevada) são independentes dos limiares de penalidade. Os estados, eventos e alertas persistidos foram implementados parcialmente; testes PostgreSQL e rotina de retenção ainda estão pendentes. Os fluxos de verificação/recuperação não são implementados nesta entrega.


### Verificação de e-mail — TASK-011

A estrutura técnica de persistência de tokens existe, mas a jornada de verificação está desativada/simulada por decisão do responsável. Nenhum token/link é gerado ou disponibilizado, nenhum e-mail é enviado, nenhum endpoint de emissão/reenvio/confirmação é exposto e `emailVerifiedAt` permanece inalterado. Contas não verificadas podem autenticar normalmente.


## Decisões técnicas complementares de autenticação — 2026-11-29

O responsável aprovou, para orientar a implementação da proteção progressiva:

- Atraso pós-verificação de senha inválida durante penalidade: 250 ms, 500 ms, 1 s e 2 s, com teto de 2 s; cadência independente por conta/IP, aplicando o maior atraso quando ambas estiverem penalizadas; reinício da cadência após 15 minutos sem falhas durante a penalidade.
- Admissão Argon2id inicial: 4 verificações simultâneas, fila de até 8 requisições e espera máxima de 2 segundos. Saturação/timeout resulta em indisponibilidade temporária genérica. São parâmetros iniciais ainda sujeitos a teste de carga.
- Identificadores protegidos com HMAC-SHA-256 e chaves derivadas separadas por finalidade; endereço IP exato IPv4/IPv6, sem agrupamento de prefixo; cabeçalhos encaminhados somente de proxies explicitamente confiáveis.
- Fail-closed quando o PostgreSQL estiver indisponível ou não for possível aplicar os controles obrigatórios com segurança.

A ADR-0016 está Accepted. A espera limitada foi implementada com no máximo 32 respostas pendentes por instância, sem fila adicional, timeout máximo de 3 segundos, cancelamento em desconexão e HTTP 503 genérico na saturação. A rotação/versionamento HMAC foi aprovada no ADR-0018: uma chave ativa e uma anterior, migração atômica dos estados, gravação somente na versão ativa e retenção mínima de 24 horas após a rotação, estendida enquanto houver registros antigos. A derivação HMAC, normalização IPv4/IPv6, resolução de IP e persistência parcial de estados/eventos/alertas foram implementadas nesta branch; testes ainda não executados, migração HMAC concorrente e rotina de retenção/limpeza continuam pendentes.

## Integração de pagamentos Staging (FEAT-005)

- O token JUNTOS_SE_FAZ_API_TOKEN é segredo exclusivamente do backend. Não deve ser enviado ao Next.js cliente, incluído em respostas, commits, arquivos de exemplo com valor real ou logs.
- O backend usa base URL fixa do Staging, timeout limitado e valida ambiente, simulated=true, identificador e dados essenciais da resposta antes de atualizar o estado local.
- O navegador envia somente o método PIX/CARD. Dados de cartão, CVV e credenciais financeiras não são coletados nem armazenados.
- Somente o cliente proprietário pode iniciar tentativas ou solicitar as ações demonstrativas de aprovação/recusa; somente o prestador participante pode concluir o serviço.
- A UI deve identificar toda aprovação como simulada. Nenhuma resposta Staging pode ser apresentada como recebimento financeiro real.
- Não confiar em estado financeiro informado pelo cliente, query string, callback não autenticado ou webhook não comprovado.
- Referências e IDs externos são persistidos sem token Bearer ou payloads desnecessários. O índice parcial impede tentativas ativas concorrentes para uma mesma etapa.
