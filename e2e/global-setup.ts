import { Client } from 'pg';
import { seed } from '../apps/api/src/database/seed';

/** Wipes the E2E database and loads the reproducible demo data before the browser tests run. */
export default async function globalSetup(): Promise<void> {
  const url = process.env.E2E_DATABASE_URL!;
  if (!/test/i.test(new URL(url).pathname)) throw new Error(`Refusing to wipe ${url}: name must contain "test"`);
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query('DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;');
  await client.end();
  await seed(url);
}
