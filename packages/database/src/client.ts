import * as fs from 'fs';
import * as path from 'path';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { Pool, PoolConfig } from 'pg';
import * as schema from './schema/index';
import * as relations from './relations/index';

const fullSchema = { ...schema, ...relations };

export type FoodLoopDatabase = NodePgDatabase<typeof fullSchema>;

let globalPool: Pool | null = null;
let globalDb: FoodLoopDatabase | null = null;
let configuredConnectionString: string | null = null;

function loadEnvIfUnset(): void {
  if (process.env.DATABASE_URL) {
    return;
  }

  const candidatePaths = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), 'packages/database/.env'),
    path.resolve(process.cwd(), 'apps/api/.env'),
    path.resolve(__dirname, '../../.env'),
    path.resolve(__dirname, '../../../apps/api/.env'),
  ];

  for (const envPath of candidatePaths) {
    if (fs.existsSync(envPath)) {
      try {
        // Optional dotenv loading for standalone CLI scripts (seed, verify, migrate)
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        require('dotenv').config({ path: envPath });
        if (process.env.DATABASE_URL) {
          return;
        }
      } catch {
        // Ignore when dotenv is absent in production bundles
      }
    }
  }
}

export function resolveDatabaseUrl(explicitUrl?: string): string {
  loadEnvIfUnset();
  const url = explicitUrl || process.env.DATABASE_URL;
  if (!url) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('DATABASE_URL environment variable is required in production');
    }
    return 'postgresql://foodloop_user:foodloop_password@localhost:5432/foodloop_db';
  }
  return url;
}

export function getDatabasePool(connectionString?: string): Pool {
  const connStr = resolveDatabaseUrl(connectionString);

  if (!globalPool || (connectionString && configuredConnectionString && configuredConnectionString !== connStr)) {
    if (globalPool) {
      void globalPool.end().catch(() => undefined);
      globalDb = null;
    }

    const useSsl =
      process.env.DB_SSL === 'true' ||
      connStr.includes('sslmode=require') ||
      connStr.includes('ssl=true');

    const poolConfig: PoolConfig = {
      connectionString: connStr,
      max: parseInt(process.env.DB_POOL_MAX || '20', 10),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      ssl: useSsl ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
    };

    configuredConnectionString = connStr;
    globalPool = new Pool(poolConfig);

    globalPool.on('error', (err) => {
      console.error('Unexpected error on idle PostgreSQL client:', err);
    });
  }

  return globalPool;
}

export function initDatabase(connectionString?: string): FoodLoopDatabase {
  const pool = getDatabasePool(connectionString);
  if (!globalDb) {
    globalDb = drizzle(pool, { schema: fullSchema });
  }
  return globalDb;
}

export function createDbClient(connectionString?: string): FoodLoopDatabase {
  return initDatabase(connectionString);
}

/**
 * Lazy proxy so importing @foodloop/database does not prematurely open a pool
 * before NestJS ConfigService or dotenv finishes initializing.
 */
export const db: FoodLoopDatabase = new Proxy({} as FoodLoopDatabase, {
  get(_target, prop, receiver) {
    const client = initDatabase();
    const value = Reflect.get(client as object, prop, receiver);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});

export async function ensurePostgisExtension(database: FoodLoopDatabase = db): Promise<void> {
  await database.execute(sql`CREATE EXTENSION IF NOT EXISTS postgis;`);
}

export async function verifyDatabaseConnection(connectionString?: string): Promise<{
  connected: boolean;
  postgresVersion: string | null;
  postgisVersion: string | null;
  error?: string;
}> {
  const pool = getDatabasePool(connectionString);
  try {
    const client = await pool.connect();
    try {
      const pgRes = await client.query('SELECT version() AS version;');
      let postgisVersion: string | null = null;
      try {
        const gisRes = await client.query('SELECT PostGIS_Version() AS postgis;');
        postgisVersion = gisRes.rows[0]?.postgis ?? null;
      } catch {
        postgisVersion = null;
      }
      return {
        connected: true,
        postgresVersion: pgRes.rows[0]?.version ?? null,
        postgisVersion,
      };
    } finally {
      client.release();
    }
  } catch (err: any) {
    return {
      connected: false,
      postgresVersion: null,
      postgisVersion: null,
      error: err?.message || 'Unable to connect to PostgreSQL',
    };
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (globalPool) {
    await globalPool.end();
    globalPool = null;
    globalDb = null;
    configuredConnectionString = null;
  }
}

export { schema, relations };
