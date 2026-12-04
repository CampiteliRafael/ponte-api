import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppModule } from './app.module.js';
import { createInternalApiAuthMiddleware } from './auth/internal-api-auth.middleware.js';
import { parseTrustedProxyCidrs } from './auth/client-ip.js';
import { createClientIpMiddleware } from './auth/client-ip.middleware.js';
import {
  createAuthSecurityMiddleware,
  parseAllowedOrigins,
} from './auth/auth-security.middleware.js';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../.env',
);
loadEnv({ path: envPath });

async function bootstrap(): Promise<void> {
  const trustedProxyCidrs = parseTrustedProxyCidrs(
    process.env.TRUSTED_PROXY_CIDRS,
  );
  const allowedOrigins = parseAllowedOrigins(process.env.AUTH_ALLOWED_ORIGINS);
  const internalApiSecret = process.env.API_INTERNAL_SHARED_SECRET;
  if (!internalApiSecret || internalApiSecret.length < 32) {
    throw new TypeError(
      'API_INTERNAL_SHARED_SECRET must contain at least 32 characters.',
    );
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });

  app.use(createInternalApiAuthMiddleware(internalApiSecret));
  app.useBodyParser('json', { limit: '1mb' });
  app.use(createClientIpMiddleware(trustedProxyCidrs));
  app.use(createAuthSecurityMiddleware(allowedOrigins));
  app.enableShutdownHooks();
  app.setGlobalPrefix('api/v1');

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
}

void bootstrap();
