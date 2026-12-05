import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.ts';
import { normalizeEmailAddress } from '../src/users/email-address.ts';

const DEMO_REQUEST_TITLE =
  '[DEMO PAYMENT] Serviço fictício para avaliação da API';

function requiredEnvironmentVariable(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function assertSafeDemoDatabase(connectionString: string): void {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error(
      'Demo payment seed is allowed only when NODE_ENV=development.',
    );
  }
  if (process.env.SEED_DEMO_PAYMENT_ENABLED !== 'true') {
    throw new Error(
      'Set SEED_DEMO_PAYMENT_ENABLED=true to explicitly enable demo payment data.',
    );
  }

  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }

  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  if (
    !['localhost', '127.0.0.1', '::1'].includes(host) ||
    database !== 'ponte_api'
  ) {
    throw new Error(
      'Demo payment seed accepts only the local ponte_api database (never ponte_api_test or remote databases).',
    );
  }
}

async function main(): Promise<void> {
  const connectionString = requiredEnvironmentVariable('DATABASE_URL');
  assertSafeDemoDatabase(connectionString);

  const clientEmail = normalizeEmailAddress(
    requiredEnvironmentVariable('SEED_CLIENT_EMAIL'),
  ).emailNormalized;
  const providerEmail = normalizeEmailAddress(
    requiredEnvironmentVariable('SEED_PROVIDER_EMAIL'),
  ).emailNormalized;

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    const [client, provider] = await Promise.all([
      prisma.user.findUnique({
        where: { emailNormalized: clientEmail },
        include: { clientProfile: true },
      }),
      prisma.user.findUnique({
        where: { emailNormalized: providerEmail },
        include: { providerProfile: true },
      }),
    ]);

    if (
      !client ||
      client.role !== 'CLIENT' ||
      client.status !== 'ACTIVE' ||
      !client.clientProfile
    ) {
      throw new Error(
        'Run npm run prisma:seed first and ensure the configured client account is active.',
      );
    }
    if (
      !provider ||
      provider.role !== 'PROVIDER' ||
      provider.status !== 'ACTIVE' ||
      !provider.providerProfile?.isActive
    ) {
      throw new Error(
        'Run npm run prisma:seed first and ensure the configured provider account is active.',
      );
    }

    const now = new Date();
    const request =
      (await prisma.serviceRequest.findFirst({
        where: { clientId: client.id, title: DEMO_REQUEST_TITLE },
      })) ??
      (await prisma.serviceRequest.create({
        data: {
          clientId: client.id,
          title: DEMO_REQUEST_TITLE,
          description:
            'Registro sintético criado exclusivamente para demonstrar o fluxo de pagamentos da Ponte Payments API em ambiente local.',
          category: 'TECHNOLOGY',
          mode: 'REMOTE',
          city: 'Campo Grande',
          state: 'MS',
          desiredExecutionAt: new Date(now.getTime() + 5 * 86_400_000),
          status: 'CONTRACTED',
          expiresAt: new Date(now.getTime() + 30 * 86_400_000),
        },
      }));

    const proposal =
      (await prisma.proposal.findFirst({
        where: { serviceRequestId: request.id, providerId: provider.id },
      })) ??
      (await prisma.proposal.create({
        data: {
          serviceRequestId: request.id,
          providerId: provider.id,
          amountCents: 20_000,
          description:
            'Proposta fictícia para demonstração. Valor total: R$ 200,00.',
          estimatedCompletionAt: new Date(now.getTime() + 4 * 86_400_000),
          status: 'ACCEPTED',
        },
      }));

    if (proposal.status !== 'ACCEPTED' || proposal.amountCents !== 20_000) {
      throw new Error(
        'The existing demo proposal differs from the expected fixture. Review it manually; no existing data was overwritten.',
      );
    }

    const contract =
      (await prisma.contract.findUnique({
        where: { proposalId: proposal.id },
      })) ??
      (await prisma.contract.create({
        data: {
          serviceRequestId: request.id,
          proposalId: proposal.id,
          clientId: client.id,
          providerId: provider.id,
          totalAmountCents: 20_000,
          status: 'AWAITING_INITIAL_PAYMENT',
          acceptedAt: now,
          initialPaymentDueAt: new Date(now.getTime() + 7 * 86_400_000),
        },
      }));

    if (
      contract.clientId !== client.id ||
      contract.providerId !== provider.id ||
      contract.status !== 'AWAITING_INITIAL_PAYMENT' ||
      contract.totalAmountCents !== 20_000
    ) {
      throw new Error(
        'The existing demo contract is not eligible for an initial payment. No existing state was changed.',
      );
    }

    const payment =
      (await prisma.payment.findUnique({
        where: {
          contractId_stage: { contractId: contract.id, stage: 'INITIAL' },
        },
      })) ??
      (await prisma.payment.create({
        data: {
          contractId: contract.id,
          stage: 'INITIAL',
          amountCents: 10_000,
          status: 'PENDING',
          dueAt: contract.initialPaymentDueAt,
        },
      }));

    if (
      payment.status !== 'PENDING' ||
      payment.amountCents !== 10_000 ||
      payment.dueAt <= now
    ) {
      throw new Error(
        'The existing demo payment is not eligible for a new attempt. No existing state was changed.',
      );
    }

    console.info('Demo payment data is ready.');
    console.info(`Client login: ${client.email}`);
    console.info(`Provider login: ${provider.email}`);
    console.info(`Contract ID: ${contract.id}`);
    console.info(`Payment stage: INITIAL (R$ 100,00)`);
    console.info(
      'Use the client account to authenticate and test POST /payments in Swagger.',
    );
    console.info(
      'This command creates only local synthetic records; it does not contact the payment gateway.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    'Demo payment seed failed:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
