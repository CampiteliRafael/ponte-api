# Ponte — Plataforma de contratação de serviços

Aplicação Full Stack para conectar clientes e prestadores. O cliente publica uma
solicitação, recebe propostas, escolhe um prestador e acompanha a contratação e
seus pagamentos.

## O que pode ser testado

- Cadastro e acesso como cliente ou prestador.
- Publicação de solicitações e envio/aceite de propostas.
- Contratações, notificações e acompanhamento do serviço.
- Pagamento demonstrativo dividido em sinal e saldo.
- Histórico de pagamentos e tratamento de ocorrências.

## Gateway de pagamento

A integração utiliza o **Juntos Se Faz Gateway**, exclusivamente no ambiente
Staging. O backend envia as solicitações à API do gateway; as tentativas e seu
histórico também são registrados no banco local do projeto.

O Staging é uma simulação: não transfere dinheiro, não confirma recebimento real
e não deve ser usado com dados verdadeiros de pagamento. Para testar pagamentos,
é necessário configurar um token Staging válido na variável
`JUNTOS_SE_FAZ_API_TOKEN`, somente no backend. O token não é fornecido nem
versionado neste repositório.

Documentação do gateway: <https://www.juntosefaz.com.br/gateway/docs>.

## Executar no seu computador

É necessário ter o **Docker Desktop** instalado e aberto. No PowerShell, na pasta
do projeto:

Se você já tinha um clone do repositório com o nome anterior, atualize o remote
para o endereço canônico:

```powershell
git remote set-url origin https://github.com/CampiteliRafael/ponte-servicos.git
git remote -v
```

Se já existe um arquivo `.env`, não o sobrescreva automaticamente: ele pode
conter credenciais locais e apontar para um volume PostgreSQL já existente.
Consulte [Ambiente e Operação](docs/09-environment-and-operations.md) antes de
alterar os nomes internos do banco.

1. Crie o arquivo local de configuração:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Siga [Ambiente e Operação](docs/09-environment-and-operations.md) para
   substituir as senhas e chaves de exemplo por valores locais próprios. Se for
   testar pagamentos, preencha `JUNTOS_SE_FAZ_API_TOKEN` com o token Staging
   recebido de forma privada. Mantenha `.env` somente no seu computador.
3. Inicie a aplicação:

   ```powershell
   docker compose up --build -d
   docker compose ps
   ```

4. Quando os serviços estiverem prontos, abra <http://localhost:3000>.
5. Para encerrar sem apagar os dados locais:

   ```powershell
   docker compose down
   ```

Na primeira inicialização, o Docker baixa as dependências e pode levar alguns
minutos. Para instruções detalhadas e solução de problemas, consulte
[Ambiente e Operação](docs/09-environment-and-operations.md).

## Testar o pagamento manualmente

O teste manual não exige criar dados por script: a própria interface permite
criar as duas contas, a solicitação, a proposta e a contratação. Use duas sessões
de navegador para alternar entre cliente e prestador e siga o
[Guia do Usuário](docs/13-user-guide.md), seção **Testar pagamentos manualmente
no Gateway Staging**.

Resumo da jornada:

1. Cliente publica uma solicitação.
2. Prestador envia uma proposta.
3. Cliente aceita a proposta e inicia o pagamento do sinal via PIX.
4. Cliente escolhe **Simular aprovação no Staging**.
5. Prestador registra a conclusão do serviço.
6. Cliente inicia o pagamento do saldo via cartão e simula a aprovação.
7. A contratação fica quitada na aplicação e as duas etapas aparecem no histórico.

Se não houver token Staging configurado no backend, as demais funcionalidades
continuam disponíveis, mas não será possível iniciar pagamentos. As aprovações
são demonstrações, não movimentações financeiras reais.

### Teste automatizado do pagamento

O teste Playwright `e2e/payments.spec.ts` cria contas sintéticas e executa a mesma
jornada completa. Não é necessário criar um script separado para popular o banco.
Para executá-lo, além do token, configure um banco de dados isolado para E2E e
rode:

```powershell
pnpm exec playwright test e2e/payments.spec.ts
```

Esse teste requer Node.js, pnpm e um banco cujo nome identifique claramente um
ambiente de teste/E2E. Ele não deve apontar para o banco principal. Veja
[Testes e CI](docs/08-testing-and-ci.md) para os detalhes de configuração.

## Tecnologias

- **Interface e BFF:** TypeScript, React e Next.js.
- **API:** TypeScript e NestJS.
- **Banco de dados:** PostgreSQL, Prisma ORM e Prisma Migrate.
- **Processamento em segundo plano:** Redis e BullMQ.
- **Execução local:** Docker Compose.
- **Testes:** Vitest e Playwright.

## Documentação

- [Guia do Usuário](docs/13-user-guide.md): como percorrer as funcionalidades.
- [Ambiente e Operação](docs/09-environment-and-operations.md): configuração e execução local.
- [Testes e CI](docs/08-testing-and-ci.md): testes automatizados e integração contínua.
- [Padrões da API](docs/06-api-guidelines.md): rotas, permissões e comportamento da API.
- [Definição do Produto](docs/01-product-definition.md) e
  [Requisitos Funcionais](docs/02-functional-requirements.md): objetivo e regras.
- [Arquitetura](docs/04-architecture.md), [Design System](docs/05-design-system.md)
  e [Segurança](docs/10-security.md): decisões técnicas do projeto.

A API REST está documentada manualmente em
[Padrões da API](docs/06-api-guidelines.md); o projeto não oferece uma interface
interativa Swagger/OpenAPI nesta versão.

## Uso de inteligência artificial

Foram utilizados **ChatGPT** e **GitHub Copilot (Copilot SDK no VS Code)** como
apoio à pesquisa e análise da documentação do gateway, organização de requisitos,
implementação de funcionalidades da interface e da API, testes automatizados,
documentação e investigação de falhas de integração contínua.

Entre os trabalhos desenvolvidos com esse apoio estão os fluxos de autenticação,
layouts e navegação, notificações, integração de pagamentos Staging e testes
unitários e E2E. O código foi avaliado por leitura das alterações e por
verificações automatizadas pertinentes, incluindo lint, typecheck, testes e
execução local da jornada de pagamentos. O responsável pelo projeto deve fazer a
revisão final, compreender as decisões e estar preparado para explicar o código.

## Publicação

Não há uma instância hospedada para esta versão; a aplicação é executada
localmente conforme as instruções acima.
