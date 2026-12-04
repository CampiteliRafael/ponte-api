# Adaptação do Ponte para API independente de pagamentos

## Decisões

- Escopo da aplicação NestJS: pagamentos.
- Autenticação externa: JWT Bearer independente do BFF.
- Banco: PostgreSQL com Prisma.
- Gateway: Juntos Se Faz Staging.
- Repositório: ponte-api; o repositório original Ponte permanece preservado.

## Composição da aplicação

O AppModule registra somente controllers e providers necessários à API de pagamentos: health checks, autenticação JWT, pagamentos, consultas, gateway, notificações usadas pelo fluxo financeiro, Prisma e documentação OpenAPI.

A aplicação não registra o frontend Next.js nem exige chamadas server-to-server autenticadas por segredo compartilhado. O cliente consome diretamente o NestJS e envia Authorization: Bearer.

## Dependências de domínio mantidas

O escopo HTTP é pagamentos, mas o schema e as migrations mantêm entidades referenciadas pelo fluxo financeiro. User é necessário para autenticação e ownership. Contract é necessário para titularidade, etapa, prazo e estado. Proposal e ServiceRequest participam das transições existentes quando o pagamento inicial expira. Notification é usada para registrar eventos do fluxo.

Não remover essas dependências sem migração e aprovação explícita das regras de negócio.

## Autenticação

POST /api/v1/auth/login valida credenciais por meio do AuthService existente sem criar sessão de navegador. JwtTokenService emite JWT HS256 com expiração configurável. JwtAuthGuard valida assinatura e claims, consulta o usuário no banco e confirma que a conta permanece ativa e que o papel não foi alterado.

As rotas de pagamento exigem JWT. Não são exigidos cookie de sessão, token CSRF, Origin do navegador ou API_INTERNAL_SHARED_SECRET.

## Contratos HTTP

O prefixo é /api/v1. A API expõe liveness, health check do banco, login, identidade autenticada, criação de tentativas, simulações Staging e consultas de pagamentos próprios. As listagens são paginadas e filtráveis por etapa e estado, sempre com filtro de titularidade aplicado no banco.

## Documentação

GET /api/v1/openapi.json entrega a especificação OpenAPI. GET /api/v1/docs entrega a página Swagger UI. A especificação precisa ser mantida junto com os controllers e os DTOs/validações reais.

## Regras financeiras

A adaptação não altera divisão de valores, cálculo em centavos, prazos, estados, transições, autorização de propriedade ou integração simulada. O gateway Staging permanece a única autoridade para as respostas de aprovação/recusa da demonstração.
