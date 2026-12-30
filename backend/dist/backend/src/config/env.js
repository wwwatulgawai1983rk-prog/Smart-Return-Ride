"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ENV = void 0;
exports.validateProductionEnv = validateProductionEnv;
exports.isProduction = isProduction;
exports.isDevelopment = isDevelopment;
exports.isTest = isTest;
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
// Load .env from workspace root (one level up from backend/)
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../../.env') });
// Also try backend-local .env
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../.env') });
function optionalEnv(key, defaultVal = '') {
    return (process.env[key] ?? defaultVal).trim();
}
function isPlaceholder(value) {
    const normalized = value.toLowerCase();
    return (!normalized ||
        normalized.includes('placeholder') ||
        normalized.includes('your_') ||
        normalized.includes('changeme') ||
        normalized.includes('dev_jwt_secret') ||
        normalized.includes('dev_jwt_refresh_secret') ||
        normalized.includes('dev_local_jwt') ||
        normalized.includes('dev_sms_key') ||
        normalized.includes('admin@srr2026'));
}
const nodeEnv = (process.env.NODE_ENV ?? 'development');
const prodMode = nodeEnv === 'production';
// Never supply known hardcoded fallback secrets when NODE_ENV === 'production'.
const rawJwtAccessSecret = optionalEnv('JWT_ACCESS_SECRET', optionalEnv('JWT_SECRET', ''));
const rawJwtRefreshSecret = optionalEnv('JWT_REFRESH_SECRET', '');
const rawAdminBootstrapPassword = optionalEnv('ADMIN_BOOTSTRAP_PASSWORD', '');
const rawDatabaseUrl = optionalEnv('DATABASE_URL', '');
exports.ENV = {
    NODE_ENV: nodeEnv,
    PORT: parseInt(optionalEnv('PORT', '4000'), 10),
    // Database
    DATABASE_URL: prodMode
        ? rawDatabaseUrl
        : rawDatabaseUrl || 'postgresql://postgres:password@localhost:5432/smart_return_ride',
    DB_POOL_MAX: parseInt(optionalEnv('DB_POOL_MAX', '20'), 10),
    DB_IDLE_TIMEOUT_MS: parseInt(optionalEnv('DB_IDLE_TIMEOUT_MS', '30000'), 10),
    DB_CONNECTION_TIMEOUT_MS: parseInt(optionalEnv('DB_CONNECTION_TIMEOUT_MS', '5000'), 10),
    USE_IN_MEMORY_DB: optionalEnv('USE_IN_MEMORY_DB', '') === 'true',
    ALLOW_MAPS_FALLBACK: optionalEnv('ALLOW_MAPS_FALLBACK', 'true') === 'true',
    // JWT (hardcoded fallbacks strictly restricted to non-production)
    JWT_SECRET: prodMode
        ? rawJwtAccessSecret
        : rawJwtAccessSecret || 'dev_jwt_secret_change_in_production_min32chars!!',
    JWT_REFRESH_SECRET: prodMode
        ? rawJwtRefreshSecret
        : rawJwtRefreshSecret || 'dev_jwt_refresh_secret_change_in_production_min32chars!!',
    JWT_ACCESS_EXPIRES_IN: optionalEnv('JWT_ACCESS_EXPIRES_IN', '1h'),
    JWT_REFRESH_EXPIRES_IN: optionalEnv('JWT_REFRESH_EXPIRES_IN', '30d'),
    // Admin bootstrap
    ADMIN_BOOTSTRAP_EMAIL: optionalEnv('ADMIN_BOOTSTRAP_EMAIL', 'admin@smartreturnride.in'),
    ADMIN_BOOTSTRAP_PASSWORD: prodMode
        ? rawAdminBootstrapPassword
        : rawAdminBootstrapPassword || 'Admin@SRR2026!',
    // Google OAuth Sign-In audience verification
    GOOGLE_CLIENT_IDS: optionalEnv('GOOGLE_CLIENT_ID', optionalEnv('GOOGLE_CLIENT_IDS', ''))
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
    // Google Maps
    GOOGLE_MAPS_API_KEY: optionalEnv('GOOGLE_MAPS_API_KEY', ''),
    // Razorpay
    RAZORPAY_KEY_ID: optionalEnv('RAZORPAY_KEY_ID', ''),
    RAZORPAY_KEY_SECRET: optionalEnv('RAZORPAY_KEY_SECRET', ''),
    RAZORPAY_WEBHOOK_SECRET: optionalEnv('RAZORPAY_WEBHOOK_SECRET', ''),
    // FCM Push Notifications
    FCM_SERVER_KEY: optionalEnv('FCM_SERVER_KEY', ''),
    // SMS OTP Provider selection & credentials
    SMS_OTP_PROVIDER: optionalEnv('SMS_OTP_PROVIDER', 'auto').toLowerCase(),
    SMS_OTP_WEBHOOK_URL: optionalEnv('SMS_OTP_WEBHOOK_URL', ''),
    SMS_OTP_API_KEY: optionalEnv('SMS_OTP_API_KEY', ''),
    MSG91_AUTH_KEY: optionalEnv('MSG91_AUTH_KEY', ''),
    MSG91_TEMPLATE_ID: optionalEnv('MSG91_TEMPLATE_ID', ''),
    MSG91_SENDER_ID: optionalEnv('MSG91_SENDER_ID', ''),
    TWOFACTOR_API_KEY: optionalEnv('TWOFACTOR_API_KEY', ''),
    // WhatsApp
    WHATSAPP_WEBHOOK_URL: optionalEnv('WHATSAPP_WEBHOOK_URL', ''),
    WHATSAPP_WEBHOOK_TOKEN: optionalEnv('WHATSAPP_WEBHOOK_TOKEN', ''),
    // CORS (strict origin list in production; never wildcard '*' with credentials)
    CORS_ORIGINS: optionalEnv('CORS_ORIGIN', optionalEnv('CORS_ORIGINS', prodMode ? '' : 'http://localhost:3001,http://localhost:5173,http://localhost:3000'))
        .split(',')
        .map(s => s.trim())
        .filter(s => s && s !== '*'),
    // Rate Limiting
    RATE_LIMIT_WINDOW_MS: parseInt(optionalEnv('RATE_LIMIT_WINDOW_MS', '60000'), 10),
    RATE_LIMIT_MAX: parseInt(optionalEnv('RATE_LIMIT_MAX', '120'), 10),
    // OTP settings
    OTP_EXPIRES_SECONDS: parseInt(optionalEnv('OTP_EXPIRES_SECONDS', '300'), 10),
    OTP_MAX_ATTEMPTS: parseInt(optionalEnv('OTP_MAX_ATTEMPTS', '5'), 10),
};
/**
 * Validates required environment variables for production startup without
 * ever logging or returning secret values.
 */
function validateProductionEnv(targetEnv = process.env) {
    const mode = (targetEnv.NODE_ENV ?? 'development').trim();
    const missingOrInvalid = [];
    const warnings = [];
    if (mode !== 'production') {
        return { valid: true, missingOrInvalid, warnings };
    }
    const dbUrl = (targetEnv.DATABASE_URL ?? '').trim();
    if (!dbUrl || dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1')) {
        warnings.push('DATABASE_URL is missing or points to localhost');
        if (!dbUrl)
            missingOrInvalid.push('DATABASE_URL');
    }
    if ((targetEnv.USE_IN_MEMORY_DB ?? '').trim() === 'true') {
        missingOrInvalid.push('USE_IN_MEMORY_DB (must be false in production)');
    }
    const jwtAccess = (targetEnv.JWT_ACCESS_SECRET ?? targetEnv.JWT_SECRET ?? '').trim();
    if (!jwtAccess || jwtAccess.length < 32 || isPlaceholder(jwtAccess)) {
        missingOrInvalid.push('JWT_ACCESS_SECRET');
    }
    const jwtRefresh = (targetEnv.JWT_REFRESH_SECRET ?? '').trim();
    if (!jwtRefresh || jwtRefresh.length < 32 || isPlaceholder(jwtRefresh)) {
        missingOrInvalid.push('JWT_REFRESH_SECRET');
    }
    const adminPass = (targetEnv.ADMIN_BOOTSTRAP_PASSWORD ?? '').trim();
    if (!adminPass || adminPass.length < 8 || isPlaceholder(adminPass)) {
        warnings.push('ADMIN_BOOTSTRAP_PASSWORD is missing, short, or uses a placeholder value');
    }
    const cors = (targetEnv.CORS_ORIGIN ?? targetEnv.CORS_ORIGINS ?? '').trim();
    if (!cors) {
        warnings.push('CORS_ORIGIN is not set; browser-based Admin Panel requests will be rejected');
    }
    else if (cors.split(',').some(o => o.trim() === '*')) {
        warnings.push('Wildcard CORS_ORIGIN "*" is ignored when credentials are enabled');
    }
    const googleIds = (targetEnv.GOOGLE_CLIENT_ID ?? targetEnv.GOOGLE_CLIENT_IDS ?? '').trim();
    if (!googleIds) {
        warnings.push('GOOGLE_CLIENT_ID is not set; Google ID token audience validation will be skipped');
    }
    return {
        valid: missingOrInvalid.length === 0,
        missingOrInvalid,
        warnings,
    };
}
function isProduction() {
    return exports.ENV.NODE_ENV === 'production';
}
function isDevelopment() {
    return exports.ENV.NODE_ENV === 'development';
}
function isTest() {
    return exports.ENV.NODE_ENV === 'test';
}
//# sourceMappingURL=env.js.map