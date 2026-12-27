"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPool = getPool;
exports.query = query;
exports.getClient = getClient;
exports.withTransaction = withTransaction;
exports.closePool = closePool;
exports.testConnection = testConnection;
const pg_1 = require("pg");
const env_1 = require("./env");
let pool = null;
function getPool() {
    if (!pool) {
        pool = new pg_1.Pool({
            connectionString: env_1.ENV.DATABASE_URL,
            max: env_1.ENV.DB_POOL_MAX,
            idleTimeoutMillis: env_1.ENV.DB_IDLE_TIMEOUT_MS,
            connectionTimeoutMillis: env_1.ENV.DB_CONNECTION_TIMEOUT_MS,
            ssl: env_1.ENV.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
        });
        pool.on('error', (err) => {
            console.error('[DB] Unexpected pool error:', err.message);
        });
        pool.on('connect', () => {
            if (env_1.ENV.NODE_ENV !== 'production') {
                console.debug('[DB] New connection established');
            }
        });
    }
    return pool;
}
async function query(text, params) {
    const start = Date.now();
    const result = await getPool().query(text, params);
    if (env_1.ENV.NODE_ENV === 'development') {
        console.debug(`[DB] query (${Date.now() - start}ms) rows=${result.rowCount}`);
    }
    return result;
}
async function getClient() {
    return getPool().connect();
}
async function withTransaction(callback) {
    const client = await getClient();
    try {
        await client.query('BEGIN');
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
    }
    catch (err) {
        await client.query('ROLLBACK');
        throw err;
    }
    finally {
        client.release();
    }
}
async function closePool() {
    if (pool) {
        await pool.end();
        pool = null;
    }
}
async function testConnection() {
    try {
        const result = await query('SELECT NOW() AS now');
        console.info('[DB] Connection OK:', result.rows[0]?.now);
        return true;
    }
    catch (err) {
        console.error('[DB] Connection failed:', err.message);
        return false;
    }
}
//# sourceMappingURL=database.js.map