import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

function loadRootE2EEnvironment() {
  try {
    const envFile = readFileSync(resolve(process.cwd(), '.env'), 'utf8');
    const readValue = (name: string) => {
      const entry = envFile
        .split(/\r?\n/)
        .find((line) => line.trim().startsWith(`${name}=`));
      if (!entry) return undefined;
      const value = entry.slice(entry.indexOf('=') + 1).trim();
      return value.replace(/^['"]|['"]$/g, '');
    };

    process.env.DATABASE_URL_TEST ??= readValue('DATABASE_URL_TEST');
    process.env.JUNTOS_SE_FAZ_API_TOKEN ??= readValue(
      'JUNTOS_SE_FAZ_API_TOKEN',
    );
    process.env.E2E_SUPER_ADMIN_EMAIL ??= readValue('E2E_SUPER_ADMIN_EMAIL');
    process.env.E2E_SUPER_ADMIN_BOOTSTRAP_PASSWORD ??= readValue(
      'E2E_SUPER_ADMIN_BOOTSTRAP_PASSWORD',
    );
    process.env.E2E_SUPER_ADMIN_PASSWORD ??= readValue(
      'E2E_SUPER_ADMIN_PASSWORD',
    );
  } catch {
    // CI may not have a local .env file; workflow variables remain authoritative.
  }
}

loadRootE2EEnvironment();

const e2eDatabaseUrl =
  process.env.E2E_DATABASE_URL ??
  process.env.DATABASE_URL_TEST ??
  process.env.DATABASE_URL;

if (!e2eDatabaseUrl) {
  throw new Error(
    'E2E requires DATABASE_URL_TEST (or E2E_DATABASE_URL) for an isolated database.',
  );
}

const databaseName =
  new URL(e2eDatabaseUrl).pathname.split('/').filter(Boolean).at(-1) ?? '';
if (!/(?:^|[_-])(test|e2e)(?:$|[_-])/i.test(databaseName)) {
  throw new Error(
    'E2E refuses to run unless the database name clearly identifies a test/e2e database.',
  );
}
process.env.DATABASE_URL = e2eDatabaseUrl;

const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000';
const apiURL = process.env.E2E_API_URL ?? 'http://127.0.0.1:3001';
const webPort = new URL(baseURL).port || '3000';
const apiPort = new URL(apiURL).port || '3001';

process.env.API_INTERNAL_URL ??= apiURL;
process.env.API_INTERNAL_SHARED_SECRET ??=
  'e2e-only-internal-secret-change-me-32';
process.env.AUTH_ALLOWED_ORIGINS ??= baseURL;
process.env.AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION ??= 'e2e-v1';
process.env.AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64 ??=
  'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // Authentication admission state is IP-scoped; serialize browser journeys.
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  outputDir: 'test-results/e2e',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command:
        'pnpm --filter @ponte-servicos/api prisma:migrate:deploy && pnpm --filter @ponte-servicos/api start:dev',
      url: apiURL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        DATABASE_URL: e2eDatabaseUrl,
        PORT: apiPort,
        API_INTERNAL_SHARED_SECRET: process.env.API_INTERNAL_SHARED_SECRET,
        AUTH_ALLOWED_ORIGINS: baseURL,
        AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION:
          process.env.AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION,
        AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64:
          process.env.AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64,
        ...(process.env.JUNTOS_SE_FAZ_API_TOKEN !== undefined
          ? {
              JUNTOS_SE_FAZ_API_TOKEN: process.env.JUNTOS_SE_FAZ_API_TOKEN,
            }
          : {}),
      },
    },
    {
      command: 'pnpm --filter @ponte-servicos/web dev:e2e',
      url: baseURL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        PORT: webPort,
        API_INTERNAL_URL: apiURL,
        API_INTERNAL_SHARED_SECRET: process.env.API_INTERNAL_SHARED_SECRET,
      },
    },
  ],
});
