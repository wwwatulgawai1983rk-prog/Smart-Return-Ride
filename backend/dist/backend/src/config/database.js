"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPool = getPool;
exports.query = query;
exports.getClient = getClient;
exports.withTransaction = withTransaction;
exports.closePool = closePool;
exports.testConnection = testConnection;
exports.runAutoMigrations = runAutoMigrations;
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
        pool.on('connect', async (client) => {
            try {
                await client.query('SET search_path TO public;');
            }
            catch (err) {
                console.error('[DB] Failed to set search_path:', err.message);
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
    const client = await getPool().connect();
    await client.query('SET search_path TO public;');
    return client;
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
        await query('SET search_path TO public;');
        const result = await query('SELECT NOW() AS now, current_database(), current_schema()');
        console.info('[DB] Connection OK:', result.rows[0]);
        return true;
    }
    catch (err) {
        console.error('[DB] Connection failed:', err.message);
        return false;
    }
}
async function runAutoMigrations() {
    try {
        await query('SET search_path TO public;');
        await query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);
        await query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto";`);
        await query(`
      CREATE TABLE IF NOT EXISTS public.users (
        id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        role               VARCHAR(20) NOT NULL CHECK (role IN ('customer', 'driver', 'admin')),
        full_name          VARCHAR(120) NOT NULL,
        phone              VARCHAR(20) UNIQUE,
        email              VARCHAR(180) UNIQUE,
        password_hash      TEXT,
        avatar_url         TEXT,
        preferred_language VARCHAR(5) NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'mr')),
        is_blocked         BOOLEAN NOT NULL DEFAULT FALSE,
        block_reason       TEXT,
        fcm_token          TEXT,
        last_login_at      TIMESTAMPTZ,
        created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
        await query(`
      CREATE TABLE IF NOT EXISTS public.refresh_tokens (
        id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        token_hash   TEXT NOT NULL UNIQUE,
        expires_at   TIMESTAMPTZ NOT NULL,
        revoked_at   TIMESTAMPTZ,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
        await query(`
      CREATE TABLE IF NOT EXISTS public.otp_verifications (
        id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        phone        VARCHAR(20) NOT NULL,
        role         VARCHAR(20) NOT NULL CHECK (role IN ('customer', 'driver')),
        otp_hash     TEXT NOT NULL,
        attempts     INT NOT NULL DEFAULT 0,
        expires_at   TIMESTAMPTZ NOT NULL,
        verified_at  TIMESTAMPTZ,
        ip_address   VARCHAR(64),
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
        await query(`
      CREATE TABLE IF NOT EXISTS public.driver_profiles (
        id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id                UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE UNIQUE,
        kyc_status             VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (kyc_status IN ('pending', 'under_review', 'verified', 'rejected')),
        kyc_rejection_reason   TEXT,
        verified_by            UUID REFERENCES public.users(id),
        verified_at            TIMESTAMPTZ,
        driving_licence_number VARCHAR(50),
        driving_licence_url    TEXT,
        aadhaar_last4          VARCHAR(4),
        rating_avg             NUMERIC(3,2) NOT NULL DEFAULT 5.0,
        total_ratings          INT NOT NULL DEFAULT 0,
        total_trips            INT NOT NULL DEFAULT 0,
        total_earnings_inr     NUMERIC(12,2) NOT NULL DEFAULT 0.00,
        is_available           BOOLEAN NOT NULL DEFAULT TRUE,
        created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
        await query(`
      ALTER TABLE public.driver_profiles
        DROP CONSTRAINT IF EXISTS driver_profiles_kyc_status_check;
      ALTER TABLE public.driver_profiles
        ADD CONSTRAINT driver_profiles_kyc_status_check
        CHECK (kyc_status IN ('pending', 'under_review', 'verified', 'rejected'));
    `);
        await query(`
      CREATE TABLE IF NOT EXISTS public.app_settings (
        key          VARCHAR(100) PRIMARY KEY,
        value        JSONB NOT NULL,
        description  TEXT,
        updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
        await query(`
      INSERT INTO public.app_settings (key, value, description)
      VALUES (
        'route_matching_config',
        '{"max_deviation_km": 20, "min_overlap_pct": 5, "seat_lock_ttl_seconds": 300}'::jsonb,
        'Default route matching and seat locking configuration'
      )
      ON CONFLICT (key) DO NOTHING;
    `);
        await query(`
      CREATE TABLE IF NOT EXISTS public.customer_travel_requests (
        id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        origin_city      VARCHAR(100) NOT NULL,
        destination_city VARCHAR(100) NOT NULL,
        travel_date      VARCHAR(20) NOT NULL,
        travel_time      VARCHAR(20) NOT NULL,
        passengers       INT NOT NULL DEFAULT 1,
        vehicle_category VARCHAR(50),
        requirement_type VARCHAR(20) NOT NULL DEFAULT 'passenger' CHECK (requirement_type IN ('passenger', 'goods')),
        max_budget_inr   NUMERIC(10,2),
        notes            TEXT,
        status           VARCHAR(30) NOT NULL DEFAULT 'active',
        created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
        await query(`
      CREATE TABLE IF NOT EXISTS public.driver_travel_offers (
        id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        request_id       UUID NOT NULL REFERENCES public.customer_travel_requests(id) ON DELETE CASCADE,
        driver_id        UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        offered_fare_inr NUMERIC(10,2) NOT NULL,
        message          TEXT,
        status           VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
        created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
        console.info('[DB] Auto-migrations & app_settings seed verified successfully in public schema.');
    }
    catch (err) {
        console.error('[DB] Auto-migration error:', err.message);
        throw err;
    }
}
//# sourceMappingURL=database.js.map