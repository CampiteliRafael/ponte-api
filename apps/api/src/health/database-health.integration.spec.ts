import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { config as loadEnv } from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppModule } from '../app.module.js';
import 'reflect-metadata';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../.env',
);
loadEnv({ path: envPath });

const developmentDatabaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.DATABASE_URL_TEST;

describe.skipIf(!testDatabaseUrl)('Database health integration', () => {
  let app: INestApplication | undefined;
  let originalDatabaseUrl: string | undefined;
  let baseUrl = '';

  beforeAll(async () => {
    originalDatabaseUrl = process.env.DATABASE_URL;

    if (!testDatabaseUrl || !developmentDatabaseUrl) {
      throw new Error(
        'DATABASE_URL and DATABASE_URL_TEST are required for the integration test.',
      );
    }

    const developmentDatabase = new URL(developmentDatabaseUrl);
    const testDatabase = new URL(testDatabaseUrl);

    const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
    const sameHost =
      developmentDatabase.hostname === testDatabase.hostname ||
      (localHosts.has(developmentDatabase.hostname) &&
        localHosts.has(testDatabase.hostname));
    const samePort =
      (developmentDatabase.port || '5432') === (testDatabase.port || '5432');

    if (
      sameHost &&
      samePort &&
      developmentDatabase.pathname === testDatabase.pathname
    ) {
      throw new Error(
        'DATABASE_URL_TEST must point to a database separate from DATABASE_URL.',
      );
    }

    process.env.DATABASE_URL = testDatabaseUrl;

    app = await NestFactory.create(AppModule, {
      logger: ['error'],
      abortOnError: false,
    });
    app.setGlobalPrefix('api/v1');
    await app.listen(0, '127.0.0.1');

    const address = app.getHttpServer().address();

    if (!address || typeof address === 'string') {
      throw new Error('Could not determine the integration server address.');
    }

    baseUrl = `http://127.0.0.1:${(address as AddressInfo).port}`;
  }, 20_000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }

    if (originalDatabaseUrl) {
      process.env.DATABASE_URL = originalDatabaseUrl;
    } else {
      delete process.env.DATABASE_URL;
    }
  });

  it('executes a real Prisma query through the HTTP endpoint', async () => {
    const response = await fetch(`${baseUrl}/api/v1/health/database`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      service: 'ponte-servicos-api',
      status: 'ok',
      database: 'ok',
    });
  });
});
