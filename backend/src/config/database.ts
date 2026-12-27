import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { ENV } from './env';

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: ENV.DATABASE_URL,
      max: ENV.DB_POOL_MAX,
      idleTimeoutMillis: ENV.DB_IDLE_TIMEOUT_MS,
      connectionTimeoutMillis: ENV.DB_CONNECTION_TIMEOUT_MS,
      ssl: ENV.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    });

    pool.on('error', (err) => {
      console.error('[DB] Unexpected pool error:', err.message);
    });

    pool.on('connect', () => {
      if (ENV.NODE_ENV !== 'production') {
        console.debug('[DB] New connection established');
      }
    });
  }
  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const start = Date.now();
  const result = await getPool().query<T>(text, params);
  if (ENV.NODE_ENV === 'development') {
    console.debug(`[DB] query (${Date.now() - start}ms) rows=${result.rowCount}`);
  }
  return result;
}

export async function getClient(): Promise<PoolClient> {
  return getPool().connect();
}

export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

export async function testConnection(): Promise<boolean> {
  try {
    const result = await query('SELECT NOW() AS now');
    console.info('[DB] Connection OK:', result.rows[0]?.now);
    return true;
  } catch (err) {
    console.error('[DB] Connection failed:', (err as Error).message);
    return false;
  }
}
