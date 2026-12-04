import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppModule } from './app.module.js';
import { JwtTokenService } from './auth/jwt-token.service.js';
import { parseTrustedProxyCidrs } from './auth/client-ip.js';
import { createClientIpMiddleware } from './auth/client-ip.middleware.js';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../.env',
);
loadEnv({ path: envPath });

async function bootstrap(): Promise<void> {
  new JwtTokenService().validateConfiguration();
  const trustedProxyCidrs = parseTrustedProxyCidrs(
    process.env.TRUSTED_PROXY_CIDRS,
  );
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  app.useBodyParser('json', { limit: '1mb' });
  app.use(createClientIpMiddleware(trustedProxyCidrs));
  app.enableShutdownHooks();
  app.setGlobalPrefix('api/v1');
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
}

void bootstrap();
