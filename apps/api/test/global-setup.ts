import { Client } from 'pg';
import { runMigrations } from '../src/database/migrate';

/** Recreates the public schema of the test database and applies every migration once per run. */
export default async function globalSetup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL ?? 'postgresql://realand:realand@localhost:5432/realand_test';
  if (!/test/i.test(new URL(url).pathname)) {
    throw new Error(`Refusing to wipe "${url}": the test database name must contain "test"`);
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query('DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;');
  await client.end();
  await runMigrations(url);
}
