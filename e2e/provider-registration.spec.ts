import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('prestador cria conta com dados profissionais e consegue autenticar', async ({
  page,
}) => {
  const account = {
    fullName: 'Prestador Cadastro E2E',
    email: `e2e-provider-registration-${randomUUID()}@ponte-servicos.test`,
    password: 'E2e!SecurePassword2026',
    professionalName: 'Serviços de Tecnologia E2E',
  };

  await page.goto('/register');
  await page.getByLabel('Tipo de conta').selectOption('PROVIDER');
  await page.getByLabel('Nome completo').fill(account.fullName);
  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Senha').fill(account.password);
  await page
    .getByLabel('Nome profissional ou comercial')
    .fill(account.professionalName);
  await page
    .getByLabel('Descrição dos serviços')
    .fill('Instalação, configuração e manutenção de redes.');
  await page.getByLabel('Tecnologia e informática').check();
  await page.getByLabel('Presencial').check();
  await page.getByLabel('Remoto').check();

  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('status')).toContainText('Cadastro concluído');

  await page.getByRole('link', { name: 'Ir para login' }).click();
  await page.waitForURL('**/login');
  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Senha').fill(account.password);

  const loginResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/auth/login') &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Entrar' }).click();
  const response = await loginResponse;
  expect(response.ok()).toBeTruthy();

  const payload = (await response.json()) as {
    user: { role: string; email: string };
  };
  expect(payload.user).toMatchObject({
    role: 'PROVIDER',
    email: account.email,
  });

  await page.waitForURL('**/requests');
  await expect(
    page.getByRole('heading', { name: 'Solicitações disponíveis' }),
  ).toBeVisible();
});
