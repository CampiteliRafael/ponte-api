# ADR-0006 — ORM e ferramenta de migrações: Prisma

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

A aplicação utilizará PostgreSQL e NestJS com TypeScript. É necessário escolher uma camada de persistência que ofereça acesso tipado aos dados, integração viável com o backend e um fluxo claro de evolução versionada do schema do banco.

A decisão deve manter as regras de negócio desacopladas dos detalhes do ORM e não deve antecipar a organização física do repositório ou o gerenciador de pacotes.

## Alternativas consideradas

- **Prisma ORM + Prisma Migrate:** schema declarativo, geração de cliente tipado para TypeScript e ferramenta integrada para criar e aplicar migrações versionadas.
- **TypeORM:** integração conhecida com NestJS e suporte a entidades e migrações; utiliza um modelo mais centrado em decorators/entidades.
- **Drizzle ORM:** abordagem SQL-first com tipagem TypeScript e migrações; exige avaliar e definir mais explicitamente algumas convenções do projeto.

## Decisão

Adotar **Prisma ORM** como ORM da aplicação e **Prisma Migrate** para criação e aplicação de migrações do PostgreSQL.

O Prisma Client será utilizado na camada de infraestrutura/persistência. A lógica de domínio e os casos de uso não deverão depender diretamente de tipos ou APIs específicas do Prisma; essa fronteira será organizada por adaptadores/repositórios conforme a necessidade real da implementação.

O schema Prisma e as migrações geradas deverão ser versionados. Migrações devem ser revisadas antes de serem aplicadas e compartilhadas.

Esta decisão não define versões específicas, gerenciador de pacotes, estrutura de monorepo, estratégia de deploy, topologia de banco ou configuração final de conexão.

## Consequências

### Benefícios
- Cliente gerado e tipado para uso com TypeScript.
- Schema centralizado para descrever modelos e relações.
- Fluxo integrado de migrações versionadas.
- Ecossistema e integração viáveis com NestJS.
- Menor necessidade de escrever manualmente código repetitivo de acesso a dados.

### Custos e cuidados
- O schema Prisma e as migrações precisam ser revisados como código.
- Recursos avançados ou consultas específicas poderão exigir SQL parametrizado; nunca concatenar entrada do usuário em SQL.
- A abstração do ORM não substitui constraints, transações, índices e planejamento de concorrência no PostgreSQL.
- Mudanças destrutivas exigem avaliação de compatibilidade e dados existentes.
- Testes de integração deverão validar o comportamento real contra PostgreSQL, não apenas mocks do Prisma.

## Revisão

Revisar a decisão se limitações concretas de consultas, desempenho, compatibilidade ou manutenção demonstrarem que Prisma cria restrições relevantes para os requisitos do projeto.
