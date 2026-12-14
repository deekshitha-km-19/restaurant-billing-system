import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 5,
      idleTimeoutMillis: 5000,
      allowExitOnIdle: true,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      const code = (err as NodeJS.ErrnoException & { code?: string }).code;
      const message = err instanceof Error ? err.message : String(err);
      const isTransientIdleDisconnect =
        message.includes('Connection terminated') ||
        code === 'ECONNRESET' ||
        code === 'EPIPE' ||
        code === '57P01' ||
        code === '57P02' ||
        code === '57P03';

      // pg.Pool automatically evicts disconnected idle clients and opens fresh ones on demand.
      if (isTransientIdleDisconnect) {
        return;
      }

      console.error('SQL pool error:', message);
    });
  }
  return global._postgresPool;
};

export const closePool = async () => {
  if (global._postgresPool) {
    const activePool = global._postgresPool;
    global._postgresPool = undefined;
    await activePool.end().catch(() => {});
  }
};

const pool = createPool();
export const db = drizzle(pool, { schema });
