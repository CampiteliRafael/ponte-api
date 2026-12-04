import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

function logOccurrenceStep(step: string): void {
  console.info(`[E2E][occurrences] ${step}`);
}

function credentials(prefix: string) {
  return {
    fullName: `Pessoa ${prefix} ${randomUUID().slice(0, 8)} E2E`,
    email: `e2e-${prefix.toLowerCase()}-${randomUUID()}@ponte-servicos.test`,
    password: 'E2e!SecurePassword2026',
  };
}

function futureLocalDateTime(daysAhead: number): string {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60_000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function signInAfterSessionRevocation(
  page: Page,
  email: string,
  password: string,
) {
  const sessionResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes('/api/auth/me') &&
      response.request().method() === 'GET',
  );
  await page.goto('/login');
  const sessionResponse = await sessionResponsePromise;
  expect(
    sessionResponse.status(),
    'The previously authenticated client session must be rejected after the account block.',
  ).toBe(401);

  await expect(page.getByLabel('E-mail')).toBeVisible({ timeout: 15_000 });
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  const loginResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes('/api/auth/login') &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Entrar' }).click();
  const loginResponse = await loginResponsePromise;
  expect(
    loginResponse.ok(),
    `Client re-login failed with HTTP ${loginResponse.status()}: ${await loginResponse.text()}`,
  ).toBe(true);
  await page.waitForURL('**/requests');
  await expect(
    page.getByRole('heading', { name: 'Minhas solicitações' }),
  ).toBeVisible();
}
async function signInAndChangeInitialPassword(
  page: Page,
  email: string,
  temporaryPassword: string,
  permanentPassword: string,
) {
  let loginSubmitted = false;
  let postLoginSessionLookups = 0;
  await page.route('**/api/auth/me', async (route) => {
    if (loginSubmitted) {
      postLoginSessionLookups += 1;
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Session lookup unavailable' }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto('/login');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(temporaryPassword);
  const loginResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes('/api/auth/login') &&
      response.request().method() === 'POST',
  );
  loginSubmitted = true;
  await page.getByRole('button', { name: 'Entrar' }).click();
  const loginResponse = await loginResponsePromise;
  expect(
    loginResponse.ok(),
    `Bootstrap login failed with HTTP ${loginResponse.status()}: ${await loginResponse.text()}`,
  ).toBe(true);

  await page.waitForFunction(
    () =>
      window.location.pathname === '/auth/initial-password' ||
      document.querySelector(
        '.auth-error[role="alert"], .session-error-banner',
      ) !== null,
    undefined,
    { timeout: 15_000 },
  );
  loginSubmitted = false;
  expect(
    postLoginSessionLookups,
    'Successful login must use the authenticated user from POST /auth/login without a follow-up GET /auth/me.',
  ).toBe(0);
  if (new URL(page.url()).pathname !== '/auth/initial-password') {
    const sessionError = page.locator('.session-error-banner');
    if (await sessionError.isVisible().catch(() => false)) {
      throw new Error(
        `Login succeeded or was attempted, but session resolution failed: ${await sessionError.innerText()}`,
      );
    }
    await expect(page.locator('.auth-error[role="alert"]')).toContainText(
      'Invalid email or password.',
    );
    await signIn(page, email, permanentPassword);
    await page.waitForURL((url) => url.pathname === '/');
    return;
  }
  const temporaryPasswordInput = page.getByLabel('Senha temporária');
  await expect(temporaryPasswordInput).toBeVisible({ timeout: 15_000 });
  await temporaryPasswordInput.fill(temporaryPassword);
  await page.getByLabel('Nova senha', { exact: true }).fill(permanentPassword);
  await page
    .getByLabel('Confirme a nova senha', { exact: true })
    .fill(permanentPassword);
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();
  await page.waitForURL(/\/login\?passwordChanged=1$/);
  await signIn(page, email, permanentPassword);
  await page.waitForURL((url) => url.pathname === '/');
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
  await signIn(page, account.email, account.password);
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
  await signIn(page, account.email, account.password);
  await page.waitForURL('**/requests');
  await expect(
    page.getByRole('heading', { name: 'Solicitações disponíveis' }),
  ).toBeVisible();
}

async function createContract(
  clientPage: Page,
  providerPage: Page,
  title: string,
  professionalName: string,
) {
  await clientPage.goto('/requests');
  await clientPage.getByLabel('Título').fill(title);
  await clientPage
    .getByLabel('Descrição do serviço')
    .fill('Instalar quatro pontos de rede e testar a conectividade.');
  await clientPage.getByLabel('Categoria').selectOption('TECHNOLOGY');
  await clientPage.getByLabel('Modalidade').selectOption('IN_PERSON');
  await clientPage.getByLabel('Cidade').fill('Campo Grande');
  await clientPage.getByLabel('Estado').fill('MS');
  await clientPage
    .getByLabel('Prazo desejado para execução')
    .fill(futureLocalDateTime(14));
  await clientPage
    .getByRole('button', { name: 'Publicar solicitação' })
    .click();
  await expect(clientPage.locator('.requests-notice')).toContainText(
    'Solicitação publicada',
  );

  await providerPage.goto('/requests');
  const providerRequest = providerPage.locator('.request-card').filter({
    has: providerPage.getByRole('heading', { name: title }),
  });
  await providerRequest.getByRole('link', { name: 'Ver detalhes' }).click();
  await providerPage.getByLabel('Valor total (R$)').fill('1000.00');
  await providerPage
    .getByLabel('Descrição do serviço proposto')
    .fill('Instalação dos pontos, configuração e testes de conectividade.');
  await providerPage
    .getByLabel('Prazo estimado para conclusão')
    .fill(futureLocalDateTime(5));
  await providerPage.getByRole('button', { name: 'Enviar proposta' }).click();
  await expect(providerPage.getByRole('status')).toContainText(
    'Proposta enviada',
  );

  await clientPage.goto('/requests');
  const clientRequest = clientPage.locator('.request-card').filter({
    has: clientPage.getByRole('heading', { name: title }),
  });
  await clientRequest.getByRole('link', { name: 'Ver detalhes' }).click();
  const proposal = clientPage.locator('.request-card').filter({
    has: clientPage.getByRole('heading', { name: professionalName }),
  });
  await proposal.getByRole('button', { name: 'Aceitar proposta' }).click();
  await expect(clientPage.getByRole('status')).toContainText(
    'A contratação foi criada',
  );
}

async function openOccurrence(
  page: Page,
  contractTitle: string,
  reason: string,
  description: string,
  attachEvidence = false,
) {
  await page.goto('/occurrences');
  await page.getByLabel('Contratação').selectOption({ label: contractTitle });
  await page.getByLabel('Motivo').fill(reason);
  await page.getByLabel('Descrição do fato').fill(description);
  if (attachEvidence) {
    await page.getByLabel(/Evidências/).setInputFiles({
      name: 'evidencia-inicial.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\nE2E evidence'),
    });
  }
  await page.getByRole('button', { name: 'Registrar ocorrência' }).click();
  await page.waitForURL(/\/occurrences\/[^/]+$/);
  await expect(page.getByRole('heading', { name: reason })).toBeVisible();
  const occurrenceId = new URL(page.url()).pathname.split('/').at(-1);
  if (!occurrenceId) throw new Error('Occurrence URL did not contain an ID.');
  return occurrenceId;
}

async function createAdmin(
  superAdminPage: Page,
  fullName: string,
  email: string,
) {
  await superAdminPage.goto('/admin/accounts');
  const accountPanel = superAdminPage.locator(
    'section[aria-labelledby="create-admin-heading"]',
  );
  await accountPanel.getByLabel('Nome completo').fill(fullName);
  await accountPanel.getByLabel('E-mail').fill(email);
  await accountPanel
    .getByLabel('Motivo do provisionamento')
    .fill('Conta temporária para validação E2E do MVP.');
  await accountPanel.getByRole('button', { name: 'Criar conta ADMIN' }).click();
  await expect(accountPanel.getByRole('status')).toContainText(
    'Senha temporária',
  );
  return accountPanel.locator('code').innerText();
}

async function assignOccurrence(
  superAdminPage: Page,
  reason: string,
  administratorName: string,
) {
  await superAdminPage.goto('/admin/occurrences');
  const occurrenceCard = superAdminPage.locator('.request-card').filter({
    has: superAdminPage.getByRole('heading', { name: reason }),
  });
  await occurrenceCard
    .getByLabel('Administrador responsável')
    .selectOption({ label: `${administratorName} (ADMIN)` });
  await occurrenceCard
    .getByLabel('Justificativa de atribuição')
    .fill('Atribuição controlada no cenário E2E.');
  await occurrenceCard.getByRole('button', { name: 'Atribuir' }).click();
  await expect(superAdminPage.getByRole('status')).toContainText(
    'Atribuição administrativa registrada',
  );
}

test.describe('jornada de ocorrências e cancelamentos', () => {
  test.describe.configure({ retries: 0 });

  test('registra ocorrência, resposta, decisão, revisão e cancelamento consensual', async ({
    page,
    browser,
  }) => {
    test.setTimeout(300_000);

    const superAdminEmail = process.env.E2E_SUPER_ADMIN_EMAIL;
    const superAdminTemporaryPassword =
      process.env.E2E_SUPER_ADMIN_BOOTSTRAP_PASSWORD;
    const superAdminPassword = process.env.E2E_SUPER_ADMIN_PASSWORD;
    if (
      !superAdminEmail ||
      !superAdminTemporaryPassword ||
      !superAdminPassword
    ) {
      throw new Error(
        'E2E requires a bootstrapped super administrator and its temporary and permanent passwords.',
      );
    }

    const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000';
    const superAdminContext = await browser.newContext({ baseURL });
    const providerContext = await browser.newContext({ baseURL });
    const initialAdminContext = await browser.newContext({ baseURL });
    const reviewAdminContext = await browser.newContext({ baseURL });
    const superAdminPage = await superAdminContext.newPage();
    const providerPage = await providerContext.newPage();
    const initialAdminPage = await initialAdminContext.newPage();
    const reviewAdminPage = await reviewAdminContext.newPage();

    try {
      logOccurrenceStep('starting super-admin bootstrap login');
      await signInAndChangeInitialPassword(
        superAdminPage,
        superAdminEmail,
        superAdminTemporaryPassword,
        superAdminPassword,
      );

      logOccurrenceStep('super-admin login completed');
      const initialAdmin = credentials('AdministradorInicial');
      const reviewAdmin = credentials('AdministradorRevisao');
      const initialAdminPassword = 'E2e!InitialAdminPassword2026';
      const reviewAdminPassword = 'E2e!ReviewAdminPassword2026';
      const initialAdminTemporaryPassword = await createAdmin(
        superAdminPage,
        initialAdmin.fullName,
        initialAdmin.email,
      );
      const reviewAdminTemporaryPassword = await createAdmin(
        superAdminPage,
        reviewAdmin.fullName,
        reviewAdmin.email,
      );
      logOccurrenceStep('admin accounts provisioned');
      await signInAndChangeInitialPassword(
        initialAdminPage,
        initialAdmin.email,
        initialAdminTemporaryPassword,
        initialAdminPassword,
      );
      await signInAndChangeInitialPassword(
        reviewAdminPage,
        reviewAdmin.email,
        reviewAdminTemporaryPassword,
        reviewAdminPassword,
      );

      logOccurrenceStep('admin accounts authenticated');
      const client = credentials('ClienteOcorrencia');
      const provider = credentials('PrestadorOcorrencia');
      const professionalName = 'Prestador E2E Ocorrências';
      const firstContractTitle = `Serviço ocorrência ${randomUUID().slice(0, 8)}`;
      const secondContractTitle = `Serviço cancelamento ${randomUUID().slice(0, 8)}`;
      const firstReason = `Falha de execução ${randomUUID().slice(0, 8)}`;
      const secondReason = `Fato adicional ${randomUUID().slice(0, 8)}`;

      logOccurrenceStep('registering client and provider');
      await registerAndLoginClient(page, client);
      await registerAndLoginProvider(providerPage, provider, professionalName);
      logOccurrenceStep('accounts registered; creating contracts');
      await createContract(
        page,
        providerPage,
        firstContractTitle,
        professionalName,
      );
      await createContract(
        page,
        providerPage,
        secondContractTitle,
        professionalName,
      );

      logOccurrenceStep('contracts created; opening occurrence');
      const occurrenceId = await openOccurrence(
        page,
        firstContractTitle,
        firstReason,
        'O serviço foi entregue sem os testes de conectividade acordados.',
        true,
      );
      await expect(page.getByText('Prazo de resposta')).toBeVisible();
      const initialEvidence = page.getByRole('link', {
        name: /evidencia-inicial\.pdf/,
      });
      await expect(initialEvidence).toBeVisible();
      const [evidenceDownload] = await Promise.all([
        page.waitForEvent('download'),
        initialEvidence.click(),
      ]);
      expect(evidenceDownload.suggestedFilename()).toBe(
        'evidencia-inicial.pdf',
      );

      logOccurrenceStep('occurrence created; notifying provider');
      await providerPage.goto('/notifications');
      await expect(
        providerPage.getByRole('heading', {
          name: 'Nova ocorrência na contratação',
        }),
      ).toBeVisible();
      logOccurrenceStep('provider responding to occurrence');
      await providerPage.goto(`/occurrences/${occurrenceId}`);
      await providerPage
        .getByLabel('Nova mensagem')
        .fill(
          'Recebi o relato e apresento o registro da configuração realizada.',
        );
      await providerPage.getByLabel(/Evidências/).setInputFiles({
        name: 'resposta-prestador.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4\nProvider response evidence'),
      });
      await providerPage
        .getByRole('button', { name: 'Enviar mensagem' })
        .click();
      await expect(providerPage.getByRole('status')).toContainText(
        'Mensagem registrada no histórico',
      );
      await page.goto(`/occurrences/${occurrenceId}`);
      await expect(
        page.getByText(
          'Recebi o relato e apresento o registro da configuração realizada.',
        ),
      ).toBeVisible();
      await expect(
        page.getByRole('link', { name: /resposta-prestador\.pdf/ }),
      ).toBeVisible();

      logOccurrenceStep('provider response saved; opening second occurrence');
      await openOccurrence(
        page,
        firstContractTitle,
        secondReason,
        'O prestador deixou materiais de outro serviço no local.',
      );
      await page.goto('/occurrences');
      await expect(
        page.getByRole('heading', { name: 'Minhas ocorrências (2)' }),
      ).toBeVisible();
      await expect(
        page.locator('.request-card').filter({
          has: page.getByRole('heading', { name: firstReason }),
        }),
      ).toBeVisible();
      await expect(
        page.locator('.request-card').filter({
          has: page.getByRole('heading', { name: secondReason }),
        }),
      ).toBeVisible();

      logOccurrenceStep('occurrences listed; assigning administrator');
      await assignOccurrence(
        superAdminPage,
        firstReason,
        initialAdmin.fullName,
      );
      await initialAdminPage.goto(`/occurrences/${occurrenceId}`);
      await initialAdminPage
        .getByRole('button', { name: 'Iniciar análise' })
        .click();
      await expect(initialAdminPage.getByRole('status')).toContainText(
        'Início da análise registrado',
      );
      await initialAdminPage.getByLabel('Resultado').selectOption('PROCEDENT');
      await initialAdminPage
        .getByLabel('Responsabilidade')
        .selectOption('PROVIDER');
      await initialAdminPage
        .getByLabel('Justificativa', { exact: true })
        .fill('Os testes acordados não foram comprovados no histórico.');
      await initialAdminPage
        .getByRole('button', { name: 'Registrar decisão' })
        .click();
      await expect(initialAdminPage.getByRole('status')).toContainText(
        'Decisão inicial registrada',
      );

      await providerPage.goto(`/occurrences/${occurrenceId}`);
      await providerPage
        .getByLabel('Justificativa para revisão')
        .fill('Solicito revisão porque há evidência adicional a considerar.');
      await providerPage
        .getByRole('button', { name: 'Solicitar revisão' })
        .click();
      await expect(providerPage.getByRole('status')).toContainText(
        'Solicitação de revisão registrada',
      );
      logOccurrenceStep('review requested; assigning reviewer');
      await assignOccurrence(superAdminPage, firstReason, reviewAdmin.fullName);
      await reviewAdminPage.goto(`/occurrences/${occurrenceId}`);
      await reviewAdminPage
        .getByLabel('Resultado')
        .selectOption('INCONCLUSIVE');
      await reviewAdminPage.getByLabel('Responsabilidade').selectOption('NONE');
      await reviewAdminPage
        .getByLabel('Justificativa', { exact: true })
        .fill(
          'A revisão considerou as manifestações e as evidências anexadas.',
        );
      await reviewAdminPage
        .getByRole('button', { name: 'Registrar decisão de revisão' })
        .click();
      await expect(reviewAdminPage.getByRole('status')).toContainText(
        'Decisão final da revisão registrada',
      );
      await page.goto(`/occurrences/${occurrenceId}`);
      await expect(page.getByText('CLOSED', { exact: true })).toBeVisible();
      await expect(
        page.getByRole('heading', { name: 'Decisões administrativas' }),
      ).toBeVisible();
      await expect(page.getByText('INITIAL: PROCEDENT')).toBeVisible();
      await expect(page.getByText('REVIEW: INCONCLUSIVE')).toBeVisible();

      logOccurrenceStep('review decided; testing consensual cancellation');
      await page.goto('/contracts');
      const contract = page.locator('.contract-card').filter({
        has: page.getByRole('heading', { name: secondContractTitle }),
      });
      await contract
        .getByLabel('Motivo do cancelamento')
        .fill('As partes decidiram encerrar a contratação.');
      await contract
        .getByLabel('Termos do acordo entre as partes')
        .fill('Cancelamento consensual sem reembolso solicitado.');
      await contract.getByLabel('Reembolso acordado (centavos)').fill('0');
      await contract
        .getByRole('button', { name: 'Propor cancelamento consensual' })
        .click();
      await expect(page.getByRole('status')).toContainText(
        'Proposta de cancelamento consensual enviada',
      );

      await providerPage.goto('/contracts');
      const providerContract = providerPage.locator('.contract-card').filter({
        has: providerPage.getByRole('heading', { name: secondContractTitle }),
      });
      await providerContract
        .getByRole('button', { name: 'Aceitar acordo' })
        .click();
      await expect(providerPage.getByRole('status')).toContainText(
        'Acordo confirmado; a contratação foi cancelada',
      );
      await page.goto('/contracts');
      const cancelledContract = page.locator('.contract-card').filter({
        has: page.getByRole('heading', { name: secondContractTitle }),
      });
      await expect(
        cancelledContract.getByText('Cancelado', { exact: true }),
      ).toBeVisible();
      await expect(cancelledContract).toContainText('CONSENSUAL');

      logOccurrenceStep('consensual cancellation completed; blocking client');
      await initialAdminPage.goto('/admin/users');
      await initialAdminPage.getByLabel('Nome ou e-mail').fill(client.email);
      await initialAdminPage.getByRole('button', { name: 'Pesquisar' }).click();
      const clientAccount = initialAdminPage
        .locator('ul')
        .first()
        .getByRole('listitem')
        .filter({ hasText: client.email });
      await expect(clientAccount).toBeVisible();
      await initialAdminPage
        .getByLabel('Motivo para bloqueio/reativação')
        .fill('Validação do fluxo de revisão de bloqueio.');
      initialAdminPage.once('dialog', (dialog) => {
        void dialog.accept();
      });
      await clientAccount.getByRole('button', { name: 'Bloquear' }).click();
      await expect(
        initialAdminPage.getByText(/Conta bloqueada\. Sessões encerradas:/),
      ).toBeVisible();

      logOccurrenceStep('client blocked; submitting review');
      await page.goto('/account-review');
      await page.getByLabel('E-mail da conta').fill(client.email);
      await page.getByLabel('Senha atual da conta').fill(client.password);
      await page
        .getByLabel('Justificativa')
        .fill('Solicito a revisão do bloqueio da minha conta.');
      await page.getByRole('button', { name: 'Enviar pedido' }).click();
      await expect(
        page.getByText(
          'Solicitação recebida. Guarde o código para consultar a decisão posteriormente.',
          { exact: true },
        ),
      ).toBeVisible();
      const reviewToken = await page.locator('code').innerText();
      logOccurrenceStep('review token captured; checking pending status');
      await page.getByLabel('Código de consulta').fill(reviewToken);
      await page.getByRole('button', { name: 'Consultar' }).click();
      await expect(
        page.getByText('Sua solicitação ainda está pendente.', {
          exact: true,
        }),
      ).toBeVisible();

      logOccurrenceStep('review request submitted; admin deciding');
      await reviewAdminPage.goto('/admin/users');
      const reviewSection = reviewAdminPage.locator(
        'section[aria-labelledby="block-reviews-heading"]',
      );
      await expect(reviewSection).toContainText(client.email);
      await reviewAdminPage
        .getByLabel('Justificativa da decisão')
        .fill('A revisão confirma que o bloqueio pode ser removido.');
      await reviewSection
        .getByRole('button', { name: 'Revogar bloqueio' })
        .click();
      await expect(
        reviewAdminPage.getByText('Decisão da revisão registrada.', {
          exact: true,
        }),
      ).toBeVisible();

      await page.getByLabel('Código de consulta').fill(reviewToken);
      await page.getByRole('button', { name: 'Consultar' }).click();
      await expect(
        page.getByText('Decisão: REVOKE_BLOCK', { exact: true }),
      ).toBeVisible();
      logOccurrenceStep('decision visible; testing client login');
      await signInAfterSessionRevocation(page, client.email, client.password);
      logOccurrenceStep(
        'login submitted; waiting for authenticated destination',
      );
      await page.waitForURL('**/requests', { timeout: 30_000 });
      logOccurrenceStep('client login and redirect completed');
    } finally {
      await Promise.allSettled([
        superAdminContext.close(),
        providerContext.close(),
        initialAdminContext.close(),
        reviewAdminContext.close(),
      ]);
    }
  });
});
