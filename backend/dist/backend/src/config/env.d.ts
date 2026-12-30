export declare const ENV: {
    readonly NODE_ENV: "development" | "test" | "production";
    readonly PORT: number;
    readonly DATABASE_URL: string;
    readonly DB_POOL_MAX: number;
    readonly DB_IDLE_TIMEOUT_MS: number;
    readonly DB_CONNECTION_TIMEOUT_MS: number;
    readonly USE_IN_MEMORY_DB: boolean;
    readonly ALLOW_MAPS_FALLBACK: boolean;
    readonly JWT_SECRET: string;
    readonly JWT_REFRESH_SECRET: string;
    readonly JWT_ACCESS_EXPIRES_IN: string;
    readonly JWT_REFRESH_EXPIRES_IN: string;
    readonly ADMIN_BOOTSTRAP_EMAIL: string;
    readonly ADMIN_BOOTSTRAP_PASSWORD: string;
    readonly GOOGLE_CLIENT_IDS: string[];
    readonly GOOGLE_MAPS_API_KEY: string;
    readonly RAZORPAY_KEY_ID: string;
    readonly RAZORPAY_KEY_SECRET: string;
    readonly RAZORPAY_WEBHOOK_SECRET: string;
    readonly FCM_SERVER_KEY: string;
    readonly SMS_OTP_PROVIDER: string;
    readonly SMS_OTP_WEBHOOK_URL: string;
    readonly SMS_OTP_API_KEY: string;
    readonly MSG91_AUTH_KEY: string;
    readonly MSG91_TEMPLATE_ID: string;
    readonly MSG91_SENDER_ID: string;
    readonly TWOFACTOR_API_KEY: string;
    readonly WHATSAPP_WEBHOOK_URL: string;
    readonly WHATSAPP_WEBHOOK_TOKEN: string;
    readonly CORS_ORIGINS: string[];
    readonly RATE_LIMIT_WINDOW_MS: number;
    readonly RATE_LIMIT_MAX: number;
    readonly OTP_EXPIRES_SECONDS: number;
    readonly OTP_MAX_ATTEMPTS: number;
};
export interface EnvValidationResult {
    valid: boolean;
    missingOrInvalid: string[];
    warnings: string[];
}
/**
 * Validates required environment variables for production startup without
 * ever logging or returning secret values.
 */
export declare function validateProductionEnv(targetEnv?: NodeJS.ProcessEnv): EnvValidationResult;
export declare function isProduction(): boolean;
export declare function isDevelopment(): boolean;
export declare function isTest(): boolean;
