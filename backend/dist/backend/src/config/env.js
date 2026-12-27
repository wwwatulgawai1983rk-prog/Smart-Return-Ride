"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ENV = void 0;
exports.isProduction = isProduction;
exports.isDevelopment = isDevelopment;
exports.isTest = isTest;
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
// Load .env from workspace root (one level up from backend/)
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../../.env') });
// Also try backend-local .env
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../.env') });
function requireEnv(key, defaultVal) {
    const val = process.env[key] ?? defaultVal;
    if (!val) {
        throw new Error(`Missing required environment variable: ${key}`);
    }
    return val;
}
function optionalEnv(key, defaultVal = '') {
    return process.env[key] ?? defaultVal;
}
exports.ENV = {
    NODE_ENV: (process.env.NODE_ENV ?? 'development'),
    PORT: parseInt(optionalEnv('PORT', '4000'), 10),
    // Database
    DATABASE_URL: optionalEnv('DATABASE_URL', 'postgresql://postgres:password@localhost:5432/smart_return_ride'),
    DB_POOL_MAX: parseInt(optionalEnv('DB_POOL_MAX', '20'), 10),
    DB_IDLE_TIMEOUT_MS: parseInt(optionalEnv('DB_IDLE_TIMEOUT_MS', '30000'), 10),
    DB_CONNECTION_TIMEOUT_MS: parseInt(optionalEnv('DB_CONNECTION_TIMEOUT_MS', '5000'), 10),
    USE_IN_MEMORY_DB: optionalEnv('USE_IN_MEMORY_DB', '') === 'true',
    // JWT
    JWT_SECRET: optionalEnv('JWT_ACCESS_SECRET', optionalEnv('JWT_SECRET', 'dev_jwt_secret_change_in_production_min32chars!!')),
    JWT_REFRESH_SECRET: optionalEnv('JWT_REFRESH_SECRET', 'dev_jwt_refresh_secret_change_in_production_min32chars!!'),
    JWT_ACCESS_EXPIRES_IN: optionalEnv('JWT_ACCESS_EXPIRES_IN', '1h'),
    JWT_REFRESH_EXPIRES_IN: optionalEnv('JWT_REFRESH_EXPIRES_IN', '30d'),
    // Admin bootstrap
    ADMIN_BOOTSTRAP_EMAIL: optionalEnv('ADMIN_BOOTSTRAP_EMAIL', 'admin@smartreturnride.in'),
    ADMIN_BOOTSTRAP_PASSWORD: optionalEnv('ADMIN_BOOTSTRAP_PASSWORD', 'Admin@SRR2026!'),
    // Google Maps
    GOOGLE_MAPS_API_KEY: optionalEnv('GOOGLE_MAPS_API_KEY', ''),
    // Razorpay
    RAZORPAY_KEY_ID: optionalEnv('RAZORPAY_KEY_ID', ''),
    RAZORPAY_KEY_SECRET: optionalEnv('RAZORPAY_KEY_SECRET', ''),
    RAZORPAY_WEBHOOK_SECRET: optionalEnv('RAZORPAY_WEBHOOK_SECRET', ''),
    // FCM Push Notifications
    FCM_SERVER_KEY: optionalEnv('FCM_SERVER_KEY', ''),
    // SMS OTP
    SMS_OTP_WEBHOOK_URL: optionalEnv('SMS_OTP_WEBHOOK_URL', ''),
    SMS_OTP_API_KEY: optionalEnv('SMS_OTP_API_KEY', ''),
    // WhatsApp
    WHATSAPP_WEBHOOK_URL: optionalEnv('WHATSAPP_WEBHOOK_URL', ''),
    WHATSAPP_WEBHOOK_TOKEN: optionalEnv('WHATSAPP_WEBHOOK_TOKEN', ''),
    // CORS
    CORS_ORIGINS: optionalEnv('CORS_ORIGIN', optionalEnv('CORS_ORIGINS', 'http://localhost:3001,http://localhost:5173,http://localhost:3000'))
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
    // Rate Limiting
    RATE_LIMIT_WINDOW_MS: parseInt(optionalEnv('RATE_LIMIT_WINDOW_MS', '60000'), 10),
    RATE_LIMIT_MAX: parseInt(optionalEnv('RATE_LIMIT_MAX', '120'), 10),
    // OTP settings
    OTP_EXPIRES_SECONDS: parseInt(optionalEnv('OTP_EXPIRES_SECONDS', '300'), 10),
    OTP_MAX_ATTEMPTS: parseInt(optionalEnv('OTP_MAX_ATTEMPTS', '5'), 10),
};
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