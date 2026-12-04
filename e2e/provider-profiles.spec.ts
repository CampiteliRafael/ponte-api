import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const password = 'E2e!SecurePassword2026';

async function registerAndLogin(
  page: Page,
  role: 'CLIENT' | 'PROVIDER',
  email: string,
  professionalName?: string,
) {
  await page.goto('/register');
  await page.getByLabel('Tipo de conta').selectOption(role);
  await page.getByLabel('Nome completo').fill(`Pessoa ${role} Perfis E2E`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  if (role === 'PROVIDER') {
    await page.getByLabel('Telefone (opcional)').fill('67999990000');
    await page
      .getByLabel('Nome profissional ou comercial')
      .fill(professionalName!);
    await page
      .getByLabel('Descrição dos serviços')
      .fill('Instalação e manutenção de redes.');
    await page.getByLabel('Tecnologia e informática').check();
    await page.getByLabel('Remoto').check();
  }
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('status')).toContainText('Cadastro concluído');
  await page.getByRole('link', { name: 'Ir para login' }).click();
  await page.waitForURL('**/login');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL('**/requests');
  await expect(
    page.getByRole('heading', {
      name:
        role === 'CLIENT' ? 'Minhas solicitações' : 'Solicitações disponíveis',
    }),
  ).toBeVisible();
}

test('cliente encontra perfil público e prestador controla sua visibilidade', async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000';
  const suffix = randomUUID();
  const providerName = `Redes Profissionais ${suffix.slice(0, 6)}`;
  const anonymousContext = await browser.newContext({ baseURL });
  const anonymousPage = await anonymousContext.newPage();
  for (const route of [
    '/requests',
    '/proposals',
    '/contracts',
    '/providers',
    '/profile',
  ]) {
    await anonymousPage.goto(route);
    await anonymousPage.waitForURL('**/login');
    expect(new URL(anonymousPage.url()).pathname).toBe('/login');
  }
  await anonymousContext.close();

  const providerContext = await browser.newContext({ baseURL });
  const providerPage = await providerContext.newPage();
  await registerAndLogin(
    providerPage,
    'PROVIDER',
    `provider-profile-${suffix}@ponte-servicos.test`,
    providerName,
  );

  await providerPage.goto('/providers');
  await providerPage.waitForURL('**/');
  expect(new URL(providerPage.url()).pathname).toBe('/');
  const providerDirectoryApiStatus = await providerPage.evaluate(
    async () => (await fetch('/api/providers')).status,
  );
  expect(providerDirectoryApiStatus).toBe(403);
  const providerOwnProfileApiStatus = await providerPage.evaluate(
    async () => (await fetch('/api/providers/me')).status,
  );
  expect(providerOwnProfileApiStatus).toBe(200);

  await providerPage.goto('/profile');
  await expect(
    providerPage.getByRole('heading', { name: 'Meu perfil profissional' }),
  ).toBeVisible();
  await providerPage
    .getByLabel('Descrição dos serviços oferecidos')
    .fill('Instalação, configuração e manutenção de redes empresariais.');
  await expect(
    providerPage.getByLabel('Descrição dos serviços oferecidos'),
  ).toHaveValue('Instalação, configuração e manutenção de redes empresariais.');
  await providerPage
    .getByLabel('Cidade de atuação (opcional)')
    .fill('Campo Grande');
  await providerPage.getByLabel('Estado de atuação (opcional)').fill('MS');
  await expect(
    providerPage.getByLabel('Descrição dos serviços oferecidos'),
  ).toHaveValue('Instalação, configuração e manutenção de redes empresariais.');
  const profileUpdateRequest = providerPage.waitForRequest(
    (request) =>
      request.url().endsWith('/api/providers/me') &&
      request.method() === 'PATCH',
  );
  const profileUpdateResponse = providerPage.waitForResponse(
    (response) =>
      response.url().endsWith('/api/providers/me') &&
      response.request().method() === 'PATCH',
  );
  await providerPage.getByRole('button', { name: 'Salvar alterações' }).click();
  const updateBody = (await profileUpdateRequest).postDataJSON() as {
    servicesDescription: string;
  };
  expect(updateBody.servicesDescription).toBe(
    'Instalação, configuração e manutenção de redes empresariais.',
  );
  const updateResult = (await (await profileUpdateResponse).json()) as {
    servicesDescription: string;
  };
  expect(updateResult.servicesDescription).toBe(
    'Instalação, configuração e manutenção de redes empresariais.',
  );
  await expect(providerPage.getByRole('status')).toContainText(
    'Perfil atualizado',
  );
  const savedDescription = await providerPage.evaluate(async () => {
    const response = await fetch('/api/providers/me');
    const profile = (await response.json()) as {
      servicesDescription: string;
    };
    return profile.servicesDescription;
  });
  expect(savedDescription).toBe(
    'Instalação, configuração e manutenção de redes empresariais.',
  );
  await expect(
    providerPage.getByLabel('Descrição dos serviços oferecidos'),
  ).toHaveValue('Instalação, configuração e manutenção de redes empresariais.');

  const clientContext = await browser.newContext({ baseURL });
  const clientPage = await clientContext.newPage();
  await registerAndLogin(
    clientPage,
    'CLIENT',
    `client-provider-search-${suffix}@ponte-servicos.test`,
  );
  const clientOwnProfileApiStatus = await clientPage.evaluate(
    async () => (await fetch('/api/providers/me')).status,
  );
  expect(clientOwnProfileApiStatus).toBe(403);
  await clientPage.goto('/profile');
  await clientPage.waitForURL('**/');
  expect(new URL(clientPage.url()).pathname).toBe('/');
  await clientPage.goto('/proposals');
  await clientPage.waitForURL('**/');
  expect(new URL(clientPage.url()).pathname).toBe('/');
  await clientPage.goto('/providers');
  await expect(
    clientPage.getByRole('heading', { name: 'Encontrar prestadores' }),
  ).toBeVisible();
  await clientPage.getByLabel('Nome profissional').fill(providerName);
  await clientPage.getByLabel('Categoria').selectOption('TECHNOLOGY');
  await clientPage.getByLabel('Modalidade').selectOption('REMOTE');
  await clientPage.getByLabel('Cidade').fill('Campo Grande');
  await clientPage.getByLabel('Estado').fill('MS');
  await clientPage.getByRole('button', { name: 'Buscar prestadores' }).click();

  const result = clientPage.locator('.request-card').filter({
    has: clientPage.getByRole('heading', { name: providerName }),
  });
  await expect(result).toBeVisible();
  await result.getByRole('link', { name: 'Ver perfil' }).click();
  await expect(
    clientPage.getByRole('heading', { name: providerName }),
  ).toBeVisible();
  await expect(
    clientPage.getByText(
      'Instalação, configuração e manutenção de redes empresariais.',
    ),
  ).toBeVisible();
  await expect(
    clientPage.getByText('67999990000', { exact: true }),
  ).toHaveCount(0);

  await providerPage.goto('/profile');
  providerPage.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain(
      'Propostas e contratações existentes serão preservadas',
    );
    await dialog.accept();
  });
  await providerPage
    .getByRole('button', { name: 'Desativar perfil público' })
    .click();
  await expect(providerPage.getByRole('status')).toContainText(
    'Perfil público desativado',
  );

  await clientPage.goto('/providers');
  await clientPage.getByLabel('Nome profissional').fill(providerName);
  await clientPage.getByRole('button', { name: 'Buscar prestadores' }).click();
  await expect(
    clientPage.locator('.request-card').filter({
      has: clientPage.getByRole('heading', { name: providerName }),
    }),
  ).toHaveCount(0);

  await providerPage.goto('/profile');
  await providerPage
    .getByRole('button', { name: 'Reativar perfil público' })
    .click();
  await expect(providerPage.getByRole('status')).toContainText(
    'Perfil público ativado',
  );

  await clientContext.close();
  await providerContext.close();
});
