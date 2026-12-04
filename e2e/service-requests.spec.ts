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

async function registerAndLoginClient(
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

async function registerAndLoginProvider(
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

async function openRequestDetails(page: Page, title: string) {
  const card = page.locator('.request-card').filter({
    has: page.getByRole('heading', { name: title }),
  });
  await card.getByRole('link', { name: 'Ver detalhes' }).click();
}

async function createClientRequest(
  page: Page,
  title: string,
  description: string,
  daysAhead: number,
) {
  await expect(page.getByLabel('Título')).toBeVisible();
  await page.getByLabel('Título').fill(title);
  await page.getByLabel('Descrição do serviço').fill(description);
  await page.getByLabel('Categoria').selectOption('TECHNOLOGY');
  await page.getByLabel('Modalidade').selectOption('IN_PERSON');
  await page.getByLabel('Cidade').fill('Campo Grande');
  await page.getByLabel('Estado').fill('MS');
  await expect(page.locator('#request-attachments')).toHaveCSS(
    'border-style',
    'dashed',
  );
  await page.locator('#request-attachments').setInputFiles({
    name: 'referencia.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  });
  await page
    .getByLabel('Prazo desejado para execução')
    .fill(futureLocalDateTime(daysAhead));
  await page.getByRole('button', { name: 'Publicar solicitação' }).click();
  await expect(page.locator('.requests-notice')).toContainText(
    'Solicitação publicada',
  );
}

async function sendProposal(page: Page, amount: string) {
  await page.getByLabel('Valor total (R$)').fill(amount);
  await page
    .getByLabel('Descrição do serviço proposto')
    .fill('Instalação dos pontos, configuração e testes de conectividade.');
  await page
    .getByLabel('Prazo estimado para conclusão')
    .fill(futureLocalDateTime(5));
  await page
    .getByLabel('Observações (opcional)')
    .fill('Materiais básicos incluídos.');
  await page.getByRole('button', { name: 'Enviar proposta' }).click();
  await expect(page.getByRole('status')).toContainText('Proposta enviada');
}

test('cliente e prestadores concluem o ciclo de solicitações e propostas', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000';
  const client = credentials('Cliente');
  const providerOne = credentials('PrestadorUm');
  const providerTwo = credentials('PrestadorDois');
  const visibleTitle = `Instalação de rede ${randomUUID().slice(0, 8)}`;
  const cancelledTitle = `Reparo cancelado ${randomUUID().slice(0, 8)}`;
  const rejectedTitle = `Configuração de computadores ${randomUUID().slice(0, 8)}`;

  await registerAndLoginClient(page, client);
  await page.goto('/requests');
  await expect(page.getByLabel('Título')).toBeVisible();

  await createClientRequest(
    page,
    visibleTitle,
    'Instalar quatro pontos de rede e organizar o cabeamento.',
    14,
  );
  await expect(page.getByRole('heading', { name: visibleTitle })).toBeVisible();

  await createClientRequest(
    page,
    cancelledTitle,
    'Reparo simples em uma tomada.',
    15,
  );
  await createClientRequest(
    page,
    rejectedTitle,
    'Configuração de três computadores.',
    16,
  );

  page.once('dialog', (dialog) => dialog.accept());
  const cancelledCard = page.locator('.request-card').filter({
    has: page.getByRole('heading', { name: cancelledTitle }),
  });
  await cancelledCard
    .getByRole('button', { name: 'Cancelar solicitação' })
    .click();
  await expect(page.locator('.requests-notice')).toContainText(
    'Solicitação cancelada',
  );

  const providerOneContext = await browser.newContext({ baseURL });
  const providerOnePage = await providerOneContext.newPage();
  await registerAndLoginProvider(
    providerOnePage,
    providerOne,
    'Rede e Tecnologia',
  );
  await providerOnePage.goto('/requests');
  await openRequestDetails(providerOnePage, visibleTitle);
  const attachmentLink = providerOnePage.getByRole('link', {
    name: 'referencia.pdf',
  });
  await expect(attachmentLink).toBeVisible();
  const [download] = await Promise.all([
    providerOnePage.waitForEvent('download'),
    attachmentLink.click(),
  ]);
  expect(download.suggestedFilename()).toBe('referencia.pdf');
  await sendProposal(providerOnePage, '1255.00');

  await page.goto('/notifications');
  await expect(
    page.getByRole('heading', { name: 'Nova proposta recebida' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Abrir' }).click();
  await page.waitForURL('**/requests/**');
  await expect(page.getByRole('heading', { name: visibleTitle })).toBeVisible();

  await providerOnePage.goto('/proposals');
  await expect(
    providerOnePage.getByRole('heading', { name: visibleTitle }),
  ).toBeVisible();
  await providerOnePage.getByLabel('Valor total (R$)').fill('1300.00');
  await providerOnePage
    .getByRole('button', { name: 'Salvar alterações' })
    .click();
  await expect(providerOnePage.getByRole('status')).toContainText(
    'Proposta atualizada',
  );

  providerOnePage.once('dialog', (dialog) => dialog.accept());
  await providerOnePage
    .getByRole('button', { name: 'Retirar proposta' })
    .click();
  await expect(providerOnePage.getByRole('status')).toContainText(
    'Proposta retirada',
  );

  await providerOnePage.goto('/requests');
  await openRequestDetails(providerOnePage, visibleTitle);
  await sendProposal(providerOnePage, '1350.00');

  await page.goto('/notifications');
  await expect(
    page.getByRole('heading', { name: 'Nova proposta recebida' }),
  ).toHaveCount(2);
  await page.getByRole('button', { name: 'Marcar todas como lidas' }).click();
  await expect(
    page.getByRole('heading', { name: /0 não lidas/ }),
  ).toBeVisible();

  const providerTwoContext = await browser.newContext({ baseURL });
  const providerTwoPage = await providerTwoContext.newPage();
  await registerAndLoginProvider(
    providerTwoPage,
    providerTwo,
    'Outra Tecnologia',
  );
  await providerTwoPage.goto('/requests');
  await openRequestDetails(providerTwoPage, rejectedTitle);
  await sendProposal(providerTwoPage, '900.00');
  await providerTwoPage.goto('/requests');
  await openRequestDetails(providerTwoPage, visibleTitle);
  await sendProposal(providerTwoPage, '1400.00');

  await page.goto('/requests');
  await openRequestDetails(page, rejectedTitle);
  const proposalToReject = page.locator('.request-card').filter({
    has: page.getByRole('heading', { name: 'Outra Tecnologia' }),
  });
  await proposalToReject
    .getByRole('button', { name: 'Recusar proposta' })
    .click();
  await expect(page.getByRole('status')).toContainText('Proposta recusada');
  await providerTwoPage.goto('/notifications');
  await expect(
    providerTwoPage.getByRole('heading', { name: 'Sua proposta foi recusada' }),
  ).toBeVisible();

  await page.goto('/requests');
  await openRequestDetails(page, visibleTitle);
  const winningProposal = page.locator('.request-card').filter({
    has: page.getByRole('heading', { name: 'Rede e Tecnologia' }),
  });
  await winningProposal
    .getByRole('button', { name: 'Aceitar proposta' })
    .click();

  await expect(page.getByRole('status')).toContainText(
    'A contratação foi criada',
  );
  await expect(page.getByText('Aceita', { exact: true })).toBeVisible();
  await expect(page.getByText('Recusada', { exact: true })).toBeVisible();
  await providerOnePage.goto('/notifications');
  await expect(
    providerOnePage.getByRole('heading', { name: 'Sua proposta foi aceita' }),
  ).toBeVisible();
  await providerTwoPage.goto('/notifications');
  await expect(
    providerTwoPage.getByRole('heading', { name: 'Proposta não selecionada' }),
  ).toBeVisible();
  await winningProposal.getByText('Histórico de versões').click();
  await expect(winningProposal.getByText('Versão 1')).toBeVisible();

  await providerOneContext.close();
  await providerTwoContext.close();
});
