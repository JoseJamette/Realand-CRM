import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { runMigrations } from './database/migrate';
import { configureApp } from './setup';

async function bootstrap() {
  if (process.env.MIGRATE_ON_START !== 'false') await runMigrations();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  configureApp(app);
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, process.env.HOST ?? '0.0.0.0');
  Logger.log(`Realand CRM API listening on http://localhost:${port}/api`, 'Bootstrap');
}

bootstrap();
