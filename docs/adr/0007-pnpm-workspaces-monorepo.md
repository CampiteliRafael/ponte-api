# ADR-0007 — Organização do repositório e gerenciador de pacotes

- **Estado:** Accepted
- **Data:** 2026-11-28

## Contexto

O projeto possui duas aplicações TypeScript com responsabilidades distintas: frontend web em Next.js e API/backend em NestJS. É necessário definir como organizar o código e gerenciar dependências e scripts sem misturar os limites entre as aplicações.

## Alternativas consideradas

- **Repositórios separados:** isolamento forte, mas exige coordenar versões, contratos e mudanças entre repositórios.
- **Monorepo com pnpm workspaces:** um único repositório e lockfile/workspace, com aplicações independentes e possibilidade de compartilhar código selecionado.
- **Monorepo com outras ferramentas de workspace:** alternativas como npm ou Yarn workspaces também são viáveis, mas não foram escolhidas.

## Decisão

Adotar **monorepo com pnpm workspaces**.

Estrutura aprovada:

```text
ponte_servicos/
├── apps/
│   ├── web/              # Next.js
│   └── api/              # NestJS
├── packages/
│   └── shared/           # opcional; somente quando houver compartilhamento real
├── docs/
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

Regras:
- `apps/web` e `apps/api` serão aplicações separadas, com manifests e configurações próprios.
- O workspace raiz coordenará dependências e scripts comuns.
- `packages/shared` não é obrigatório nem precisa ser criado no início. Só deverá existir quando houver contratos, schemas ou utilitários compartilhados com consumidores concretos.
- Não compartilhar entidades internas do backend ou detalhes de persistência com o frontend.
- O workspace e os arquivos de configuração serão criados durante a implementação do esqueleto; esta decisão não afirma que já existam.

## Consequências

### Benefícios
- Um único repositório para coordenar alterações entre web e API.
- Gestão centralizada de dependências e lockfile.
- Facilidade para executar scripts e verificações em conjunto.
- Compartilhamento controlado de contratos ou validações quando fizer sentido.

### Custos e cuidados
- Configuração inicial de workspace e scripts.
- Dependências devem ser declaradas no workspace correto, evitando acoplamento acidental.
- Builds e testes precisam respeitar os limites entre aplicações.
- Código compartilhado deve permanecer pequeno e independente de ambiente; não criar pacote comum sem necessidade.
- O frontend não deverá importar código exclusivo do backend, segredos ou módulos que dependam de Node.js.

## Revisão

Revisar esta decisão se a coordenação entre aplicações gerar complexidade desproporcional, se houver necessidade real de ciclos de publicação independentes ou se o projeto passar a ter requisitos organizacionais incompatíveis com o monorepo.
