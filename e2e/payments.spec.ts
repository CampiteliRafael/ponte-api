import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

function credentials(prefix: string) {
  return {
    fullName: `Pessoa ${prefix} E2E`,
    email: `e2e-${prefix.toLowerCase()}-${randomUUID()}@ponte-servicos.test`,
    password: 'E2e!SecurePassword2026',
  };
}

function futureLocalDateTime(daysAhead: number): string {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60_000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

async function registerClient(
  page: Page,
  account: ReturnType<typeof credentials>,
) {
  await page.goto('/register');
  await page.getByLabel('Tipo de conta').selectOption('CLIENT');
  await page.getByLabel('Nome completo').fill(account.fullName);
  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Senha').fill(account.password);
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('status')).toContainText('Cadastro concluído');
  await page.getByRole('link', { name: 'Ir para login' }).click();
  await page.waitForURL('**/login');
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await expect(page.getByLabel('E-mail')).toBeVisible();
  await expect(page.getByLabel('Senha')).toBeVisible();
  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Senha').fill(account.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL('**/requests');
  await expect(
    page.getByRole('heading', { name: 'Minhas solicitações' }),
  ).toBeVisible();
}

async function registerProvider(
  page: Page,
  account: ReturnType<typeof credentials>,
  professionalName: string,
) {
  await page.goto('/register');
  await page.getByLabel('Tipo de conta').selectOption('PROVIDER');
  await page.getByLabel('Nome completo').fill(account.fullName);
  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Senha').fill(account.password);
  await page
    .getByLabel('Nome profissional ou comercial')
    .fill(professionalName);
  await page
    .getByLabel('Descrição dos serviços')
    .fill('Instalação e manutenção de redes.');
  await page.getByLabel('Tecnologia e informática').check();
  await page.getByLabel('Presencial').check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('status')).toContainText('Cadastro concluído');
  await page.getByRole('link', { name: 'Ir para login' }).click();
  await page.waitForURL('**/login');
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await expect(page.getByLabel('E-mail')).toBeVisible();
  await expect(page.getByLabel('Senha')).toBeVisible();
  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Senha').fill(account.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL('**/requests');
  await expect(
    page.getByRole('heading', { name: 'Solicitações disponíveis' }),
  ).toBeVisible();
}

async function createRequest(page: Page, title: string) {
  await page.goto('/requests');
  await expect(page.getByLabel('Título')).toBeVisible();
  await page.getByLabel('Título').fill(title);
  await page
    .getByLabel('Descrição do serviço')
    .fill('Instalar quatro pontos de rede e testar a conectividade.');
  await page.getByLabel('Categoria').selectOption('TECHNOLOGY');
  await page.getByLabel('Modalidade').selectOption('IN_PERSON');
  await page.getByLabel('Cidade').fill('Campo Grande');
  await page.getByLabel('Estado').fill('MS');
  await page
    .getByLabel('Prazo desejado para execução')
    .fill(futureLocalDateTime(5));
  await page.getByRole('button', { name: 'Publicar solicitação' }).click();
  await expect(page.locator('.requests-notice')).toContainText(
    'Solicitação publicada',
  );
}

test('cliente e prestador concluem contratação e as duas etapas simuladas do Staging', async ({
  page,
  browser,
}) => {
  test.skip(
    !process.env.JUNTOS_SE_FAZ_API_TOKEN,
    'Requer o token real do Juntos Se Faz Staging configurado no ambiente E2E.',
  );

  test.setTimeout(180_000);

  const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000';
  const client = credentials('PagamentoCliente');
  const provider = credentials('PagamentoPrestador');
  const title = `Serviço com pagamento ${randomUUID().slice(0, 8)}`;
  const professionalName = 'Prestador E2E Pagamentos';

  await registerClient(page, client);
  await createRequest(page, title);

  const providerContext = await browser.newContext({ baseURL });
  const providerPage = await providerContext.newPage();
  await registerProvider(providerPage, provider, professionalName);
  await providerPage.goto('/requests');
  const requestCard = providerPage.locator('.request-card').filter({
    has: providerPage.getByRole('heading', { name: title }),
  });
  await requestCard.getByRole('link', { name: 'Ver detalhes' }).click();
  await providerPage.getByLabel('Valor total (R$)').fill('1255.01');
  await providerPage
    .getByLabel('Descrição do serviço proposto')
    .fill('Instalação dos pontos, configuração e testes.');
  await providerPage
    .getByLabel('Prazo estimado para conclusão')
    .fill(futureLocalDateTime(4));
  await providerPage.getByRole('button', { name: 'Enviar proposta' }).click();
  await expect(providerPage.getByRole('status')).toContainText(
    'Proposta enviada',
  );

  await page.goto('/notifications');
  await expect(
    page.getByRole('heading', { name: 'Nova proposta recebida' }),
  ).toBeVisible();

  await page.goto('/requests');
  const clientRequest = page.locator('.request-card').filter({
    has: page.getByRole('heading', { name: title }),
  });
  await clientRequest.getByRole('link', { name: 'Ver detalhes' }).click();
  const proposal = page.locator('.request-card').filter({
    has: page.getByRole('heading', { name: professionalName }),
  });
  await proposal.getByRole('button', { name: 'Aceitar proposta' }).click();
  await expect(page.getByRole('status')).toContainText(
    'A contratação foi criada',
  );

  await page.goto('/contracts');
  const contract = page.locator('.contract-card').filter({
    has: page.getByRole('heading', { name: title }),
  });
  await expect(contract).toBeVisible();
  await expect(contract).toContainText('Aguardando pagamento do sinal');
  const initialPaymentButton = contract.getByRole('button', {
    name: 'Iniciar pagamento via PIX',
  });
  await expect(initialPaymentButton).toBeVisible();
  await initialPaymentButton.click();
  await expect(page.getByRole('status')).toContainText(
    'Tentativa do sinal registrada',
  );
  await contract
    .getByRole('button', { name: 'Simular aprovação no Staging' })
    .click();
  await expect(page.getByRole('status')).toContainText(
    'Aprovação simulada do sinal registrada',
  );
  await page.goto('/notifications');
  await expect(
    page.getByRole('heading', { name: 'Pagamento confirmado' }),
  ).toBeVisible();
  await providerPage.goto('/notifications');
  await expect(
    providerPage.getByRole('heading', { name: 'Pagamento confirmado' }),
  ).toBeVisible();

  await providerPage.goto('/contracts');
  const providerContract = providerPage.locator('.contract-card').filter({
    has: providerPage.getByRole('heading', { name: title }),
  });
  await providerContract
    .getByRole('button', { name: 'Marcar serviço como concluído' })
    .click();
  await expect(providerPage.getByRole('status')).toContainText(
    'Conclusão registrada',
  );
  await page.goto('/notifications');
  await expect(
    page.getByRole('heading', { name: 'Serviço marcado como concluído' }),
  ).toBeVisible();

  await page.goto('/contracts');
  const finalContract = page.locator('.contract-card').filter({
    has: page.getByRole('heading', { name: title }),
  });
  await finalContract
    .getByRole('button', { name: 'Iniciar pagamento via cartão' })
    .click();
  await expect(page.getByRole('status')).toContainText(
    'Tentativa do saldo registrada',
  );
  await finalContract
    .getByRole('button', { name: 'Simular aprovação no Staging' })
    .click();
  await expect(page.getByRole('status')).toContainText(
    'Aprovação simulada do saldo registrada',
  );
  await expect(
    finalContract.locator(':scope > .request-card-heading .request-status'),
  ).toHaveText('Quitado');

  await providerContext.close();
});
