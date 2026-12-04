# API independente de pagamentos

## Objetivo e escopo

Este repositório contém a API REST de pagamentos para o desafio técnico de Desenvolvedor Back-end Júnior. O frontend e o BFF do Ponte não fazem parte da entrega.

- Framework: NestJS com TypeScript.
- Persistência: PostgreSQL e Prisma.
- Autenticação: JWT Bearer independente de sessão de navegador.
- Gateway: Juntos Se Faz Staging.
- Documentação: OpenAPI JSON e Swagger UI.

## Isolamento de infraestrutura

O banco local da API é independente do banco do app original. O Compose utiliza o banco e usuário `ponte_api`, a porta local `5434` e o volume nomeado `ponte_api_postgres_data`. O banco de testes deve ser `ponte_api_test`. Não apontar `DATABASE_URL` ou `DATABASE_URL_TEST` para o banco do `ponte-servicos` nem reutilizar seu volume.

## Composição HTTP

O AppModule registra somente liveness, health check do banco, autenticação JWT, pagamentos e documentação. O consumidor chama diretamente o NestJS; não são necessários Next.js, cookies, CSRF ou segredo compartilhado com BFF.

## Dependências de domínio preservadas

Usuários e contratos são necessários para autenticação, titularidade, integridade referencial, etapas e prazos do pagamento. Propostas e solicitações permanecem no schema/migrations porque fazem parte do histórico e de transições já existentes do domínio. Notificações são utilizadas pelo fluxo financeiro. O histórico de migrations foi preservado para permitir atualização segura de bancos existentes.

Não remover ou simplificar essas entidades sem revisar as dependências e obter aprovação para qualquer mudança de regra de negócio.

## Autenticação

POST /api/v1/auth/login valida credenciais existentes e emite JWT. O guard verifica assinatura, expiração, existência, papel e status atual da conta. As rotas de pagamentos são limitadas a clientes ativos e os registros consultados são sempre filtrados pela titularidade no banco.

## Contratos HTTP

Prefixo: /api/v1.

- POST /auth/login e GET /auth/me.
- POST /payments e POST /contracts/:contractId/payments/:stage/attempts.
- GET /payments com paginação e filtros.
- GET /payments/:paymentId com histórico de tentativas.
- Endpoints de simulação de aprovação/recusa no gateway Staging.
- GET /health/database e GET /openapi.json; Swagger UI em /docs.

A especificação OpenAPI deve permanecer sincronizada com controllers e validações.

## Regras financeiras

A adaptação não altera divisão de valores, cálculos em centavos, prazos, estados, transições, autorização de titularidade ou comportamento do gateway. O ambiente Staging é simulado e não representa movimentação financeira real.

## Execução e validação

A aplicação, o schema Prisma e as migrations ficam na raiz do repositório. Consulte o README para configuração de ambiente, migrations, Docker Compose, comandos npm e testes.
