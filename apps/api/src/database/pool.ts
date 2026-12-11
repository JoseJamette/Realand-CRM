import { Pool } from 'pg';

/** Framework-free pool factory (used by Nest, the migrator, the seed and the test setups). */
export function createPool(url = process.env.DATABASE_URL): Pool {
  if (!url) throw new Error('DATABASE_URL is not set');
  return new Pool({ connectionString: url, max: Number(process.env.DB_POOL_MAX ?? 10) });
}
