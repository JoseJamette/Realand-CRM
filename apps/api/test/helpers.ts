import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DB, Database } from '../src/database/database.module';
import { lots, users } from '../src/database/schema';
import { configureApp } from '../src/setup';

export interface TestContext {
  app: INestApplication;
  db: Database;
  http: () => ReturnType<typeof request>;
  adminToken: string;
  advisorToken: string;
  adminId: string;
  advisorId: string;
}

export const PASSWORD = 'secret-pass-123';

/** Boots the real Nest application (same pipes, guards, filters as production) against the test DB. */
export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = configureApp(moduleRef.createNestApplication({ bodyParser: false }));
  await app.init();
  const db = app.get<Database>(DB);
  const ctx = { app, db, http: () => request(app.getHttpServer()) } as TestContext;
  await resetDatabase(ctx);
  return ctx;
}

/** Empties every table and recreates one admin and one advisor. */
export async function resetDatabase(ctx: TestContext): Promise<void> {
  await ctx.db.execute(sql`TRUNCATE appointments, installments, offers, lots, users RESTART IDENTITY CASCADE`);
  const passwordHash = await bcrypt.hash(PASSWORD, 4);
  const [admin, advisor] = await ctx.db
    .insert(users)
    .values([
      { username: 'admin', fullName: 'Admin Test', role: 'admin', passwordHash },
      { username: 'asesor', fullName: 'Asesor Test', role: 'advisor', passwordHash },
    ])
    .returning();
  ctx.adminId = admin.id;
  ctx.advisorId = advisor.id;
  ctx.adminToken = await login(ctx, 'admin');
  ctx.advisorToken = await login(ctx, 'asesor');
}

export async function login(ctx: TestContext, username: string, password = PASSWORD): Promise<string> {
  const res = await ctx.http().post('/api/auth/login').send({ username, password }).expect(200);
  return res.body.accessToken;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function createLot(ctx: TestContext, overrides: Partial<typeof lots.$inferInsert> = {}) {
  const [lot] = await ctx.db
    .insert(lots)
    .values({ block: 'A', number: String(Math.floor(Math.random() * 1e6)), areaM2: 1000, price: 100_000_000, ...overrides })
    .returning();
  return lot;
}

export const offerPayload = (lotId: string, overrides: Record<string, unknown> = {}) => ({
  lotId,
  clientName: 'Cliente Prueba',
  clientDocument: '123456789',
  clientEmail: 'cliente@example.com',
  discountType: 'none',
  discountValue: 0,
  separationAmount: 5_000_000,
  initialPercent: 30,
  initialInstallments: 2,
  ordinaryInstallments: 3,
  startDate: '2026-01-10',
  ...overrides,
});
