import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import * as path from 'path';
import { createPool } from './pool';

/** Applies every pending SQL migration in ./drizzle. Safe to run on every start. */
export async function runMigrations(url = process.env.DATABASE_URL): Promise<void> {
  const pool = createPool(url);
  try {
    // __dirname is src/database (ts-node) or dist/database (compiled): ../../drizzle in both cases
    await migrate(drizzle(pool), { migrationsFolder: path.resolve(__dirname, '../../drizzle') });
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => console.log('Migrations applied'))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
