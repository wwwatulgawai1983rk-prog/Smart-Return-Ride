"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminAuthRouter = exports.authRouter = void 0;
const crypto_1 = __importDefault(require("crypto"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../common/http");
const env_1 = require("../../config/env");
const repository_1 = require("../../db/repository");
const auth_1 = require("../../middleware/auth");
const validate_1 = require("../../middleware/validate");
const notifyHelper_1 = require("../notifications/notifyHelper");
exports.authRouter = (0, express_1.Router)();
exports.adminAuthRouter = (0, express_1.Router)();
function hashToken(raw) {
    return crypto_1.default.createHash('sha256').update(raw).digest('hex');
}
const otpRequestSchema = zod_1.z.object({
    phone: zod_1.z.string().min(8).max(20),
    role: zod_1.z.enum(['customer', 'driver']),
});
exports.authRouter.post(['/otp/request', '/send-otp', '/otp/resend', '/resend-otp'], (0, validate_1.validateBody)(otpRequestSchema), async (req, res, next) => {
    try {
        const { phone, role } = req.body;
        // Rate limiting: max OTP requests per phone per hour
        const recentCount = await repository_1.repo.countRecentOtps(phone, 3600);
        if (recentCount >= env_1.ENV.OTP_MAX_ATTEMPTS * 2) {
            throw new http_1.AppError(429, 'OTP_RATE_LIMITED', 'Too many OTP requests. Please try again later.');
        }
        const otpCode = String(Math.floor(100000 + Math.random() * 900000));
        const otpHash = await bcryptjs_1.default.hash(otpCode, 8);
        const expiresAt = new Date(Date.now() + env_1.ENV.OTP_EXPIRES_SECONDS * 1000).toISOString();
        await repository_1.repo.createOtpVerification({
            phone,
            role,
            otp_hash: otpHash,
            expires_at: expiresAt,
            ip_address: req.ip ?? null,
        });
        const dispatchResult = await notifyHelper_1.otpProvider.sendOtp({
            phone,
            otpCode,
            purpose: 'login',
            expiresInMinutes: Math.max(1, Math.round(env_1.ENV.OTP_EXPIRES_SECONDS / 60)),
        });
        if (!dispatchResult.delivered) {
            if (dispatchResult.error === 'SMS_PROVIDER_NOT_CONFIGURED') {
                throw new http_1.AppError(503, 'SMS_PROVIDER_NOT_CONFIGURED', 'SMS OTP service is not configured on the server.');
            }
            throw new http_1.AppError(502, 'SMS_DELIVERY_FAILED', 'Failed to deliver OTP via SMS provider. Please try again shortly.');
        }
        const data = {
            phone,
            expires_in_seconds: env_1.ENV.OTP_EXPIRES_SECONDS,
            delivery_provider: dispatchResult.provider,
        };
        // Never expose dev_otp in production responses
        if (env_1.ENV.NODE_ENV !== 'production') {
            data.dev_otp = otpCode;
        }
        (0, http_1.sendSuccess)(res, data, 'OTP dispatched successfully');
    }
    catch (err) {
        next(err);
    }
});
const otpVerifySchema = zod_1.z.object({
    phone: zod_1.z.string().min(8).max(20),
    role: zod_1.z.enum(['customer', 'driver']),
    otp: zod_1.z.string().length(6),
    full_name: zod_1.z.string().min(2).max(120).optional(),
    preferred_language: zod_1.z.enum(['en', 'hi', 'mr']).optional(),
});
exports.authRouter.post(['/otp/verify', '/verify-otp'], (0, validate_1.validateBody)(otpVerifySchema), async (req, res, next) => {
    try {
        const { phone, role, otp, full_name, preferred_language } = req.body;
        const record = await repository_1.repo.getLatestOtp(phone, role);
        if (!record) {
            throw new http_1.AppError(400, 'OTP_NOT_FOUND', 'No active OTP found for this phone number');
        }
        if (record.attempts >= env_1.ENV.OTP_MAX_ATTEMPTS) {
            throw new http_1.AppError(429, 'OTP_MAX_ATTEMPTS', 'Maximum OTP verification attempts exceeded');
        }
        if (new Date(record.expires_at).getTime() <= Date.now()) {
            throw new http_1.AppError(400, 'OTP_EXPIRED', 'OTP has expired. Request a new OTP.');
        }
        const match = await bcryptjs_1.default.compare(otp, record.otp_hash);
        if (!match) {
            await repository_1.repo.incrementOtpAttempts(record.id);
            throw new http_1.AppError(400, 'INVALID_OTP', 'Invalid OTP code');
        }
        await repository_1.repo.markOtpVerified(record.id);
        let user = await repository_1.repo.findUserByPhoneAndRole(phone, role);
        if (!user) {
            user = await repository_1.repo.createUser({
                role,
                full_name: full_name?.trim() || (role === 'driver' ? 'New Driver' : 'New Customer'),
                phone,
                preferred_language: preferred_language ?? 'en',
            });
        }
        else {
            if (user.is_blocked) {
                throw new http_1.AppError(403, 'ACCOUNT_BLOCKED', user.block_reason || 'Account is blocked');
            }
            user =
                (await repository_1.repo.updateUser(user.id, {
                    last_login_at: new Date().toISOString(),
                    ...(preferred_language ? { preferred_language } : {}),
                })) ?? user;
        }
        const accessToken = (0, auth_1.signAccessToken)(user);
        const refreshToken = (0, auth_1.signRefreshToken)(user);
        await repository_1.repo.saveRefreshToken(user.id, hashToken(refreshToken), new Date(Date.now() + 30 * 86400_000).toISOString());
        const driverProfile = role === 'driver' ? await repository_1.repo.getDriverProfile(user.id) : undefined;
        const { password_hash: _ph, ...safeUser } = user;
        (0, http_1.sendSuccess)(res, {
            access_token: accessToken,
            refresh_token: refreshToken,
            user: {
                ...safeUser,
                ...(driverProfile ? { driver_profile: driverProfile } : {}),
            },
        });
    }
    catch (err) {
        next(err);
    }
});
const registerSchema = zod_1.z.object({
    full_name: zod_1.z.string().min(2).max(120),
    identifier: zod_1.z.string().min(3),
    password: zod_1.z.string().min(6),
    role: zod_1.z.enum(['customer', 'driver']),
});
exports.authRouter.post('/register', (0, validate_1.validateBody)(registerSchema), async (req, res, next) => {
    try {
        const { full_name, identifier, password, role } = req.body;
        const isEmail = identifier.includes('@');
        const phone = isEmail ? null : (identifier.startsWith('+') ? identifier : `+91${identifier}`);
        const email = isEmail ? identifier : null;
        const existing = isEmail
            ? await repository_1.repo.findUserByEmailAndRole(email, role)
            : await repository_1.repo.findUserByPhoneAndRole(phone, role);
        if (existing) {
            throw new http_1.AppError(409, 'USER_EXISTS', 'Account already exists with this mobile number or email');
        }
        const passwordHash = await bcryptjs_1.default.hash(password, 10);
        const user = await repository_1.repo.createUser({
            role,
            full_name,
            phone,
            email,
            password_hash: passwordHash,
            preferred_language: 'en',
        });
        const accessToken = (0, auth_1.signAccessToken)(user);
        const refreshToken = (0, auth_1.signRefreshToken)(user);
        await repository_1.repo.saveRefreshToken(user.id, hashToken(refreshToken), new Date(Date.now() + 30 * 86400_000).toISOString());
        const driverProfile = role === 'driver' ? await repository_1.repo.getDriverProfile(user.id) : undefined;
        const { password_hash: _ph, ...safeUser } = user;
        (0, http_1.sendSuccess)(res, {
            access_token: accessToken,
            refresh_token: refreshToken,
            user: { ...safeUser, ...(driverProfile ? { driver_profile: driverProfile } : {}) },
        }, 'Account registered successfully', 201);
    }
    catch (err) {
        next(err);
    }
});
const loginSchema = zod_1.z.object({
    identifier: zod_1.z.string().min(3),
    password: zod_1.z.string().min(1),
    role: zod_1.z.enum(['customer', 'driver']),
});
exports.authRouter.post('/login', (0, validate_1.validateBody)(loginSchema), async (req, res, next) => {
    try {
        const { identifier, password, role } = req.body;
        const isEmail = identifier.includes('@');
        const phone = isEmail ? null : (identifier.startsWith('+') ? identifier : `+91${identifier}`);
        const email = isEmail ? identifier : null;
        let user = isEmail
            ? await repository_1.repo.findUserByEmailAndRole(email, role)
            : await repository_1.repo.findUserByPhoneAndRole(phone, role);
        if (!user || !user.password_hash) {
            throw new http_1.AppError(401, 'INVALID_CREDENTIALS', 'Invalid mobile/email or password');
        }
        const valid = await bcryptjs_1.default.compare(password, user.password_hash);
        if (!valid) {
            throw new http_1.AppError(401, 'INVALID_CREDENTIALS', 'Invalid mobile/email or password');
        }
        if (user.is_blocked) {
            throw new http_1.AppError(403, 'ACCOUNT_BLOCKED', user.block_reason || 'Account is blocked');
        }
        user = (await repository_1.repo.updateUser(user.id, { last_login_at: new Date().toISOString() })) ?? user;
        const accessToken = (0, auth_1.signAccessToken)(user);
        const refreshToken = (0, auth_1.signRefreshToken)(user);
        await repository_1.repo.saveRefreshToken(user.id, hashToken(refreshToken), new Date(Date.now() + 30 * 86400_000).toISOString());
        const driverProfile = role === 'driver' ? await repository_1.repo.getDriverProfile(user.id) : undefined;
        const { password_hash: _ph, ...safeUser } = user;
        (0, http_1.sendSuccess)(res, {
            access_token: accessToken,
            refresh_token: refreshToken,
            user: { ...safeUser, ...(driverProfile ? { driver_profile: driverProfile } : {}) },
        });
    }
    catch (err) {
        next(err);
    }
});
const forgotPasswordSchema = zod_1.z.object({
    identifier: zod_1.z.string().min(3),
});
exports.authRouter.post('/forgot-password', (0, validate_1.validateBody)(forgotPasswordSchema), async (req, res, next) => {
    try {
        (0, http_1.sendSuccess)(res, {
            message: 'For password recovery, please contact 24/7 customer support hotline at +91 9284790415 or email support@smartreturnride.in.',
        }, 'Password recovery info sent');
    }
    catch (err) {
        next(err);
    }
});
const refreshSchema = zod_1.z.object({ refresh_token: zod_1.z.string().min(10) });
exports.authRouter.post('/refresh', (0, validate_1.validateBody)(refreshSchema), async (req, res, next) => {
    try {
        const { refresh_token } = req.body;
        const tokenHash = hashToken(refresh_token);
        const stored = await repository_1.repo.findActiveRefreshToken(tokenHash);
        if (!stored) {
            throw new http_1.AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
        }
        const user = await repository_1.repo.findUserById(stored.user_id);
        if (!user || user.is_blocked) {
            throw new http_1.AppError(403, 'ACCOUNT_UNAVAILABLE', 'Account unavailable');
        }
        await repository_1.repo.revokeRefreshToken(tokenHash);
        const accessToken = (0, auth_1.signAccessToken)(user);
        const newRefreshToken = (0, auth_1.signRefreshToken)(user);
        await repository_1.repo.saveRefreshToken(user.id, hashToken(newRefreshToken), new Date(Date.now() + 30 * 86400_000).toISOString());
        (0, http_1.sendSuccess)(res, { access_token: accessToken, refresh_token: newRefreshToken });
    }
    catch (err) {
        next(err);
    }
});
exports.authRouter.post('/logout', auth_1.authenticate, async (req, res, next) => {
    try {
        const refreshToken = req.body?.refresh_token;
        if (typeof refreshToken === 'string' && refreshToken.length > 0) {
            await repository_1.repo.revokeRefreshToken(hashToken(refreshToken));
        }
        (0, http_1.sendSuccess)(res, { logged_out: true });
    }
    catch (err) {
        next(err);
    }
});
exports.authRouter.get('/me', auth_1.authenticate, async (req, res, next) => {
    try {
        const user = await repository_1.repo.findUserById(req.user.id);
        if (!user)
            throw new http_1.AppError(404, 'USER_NOT_FOUND', 'User not found');
        const { password_hash: _ph, ...safeUser } = user;
        const driverProfile = user.role === 'driver' ? await repository_1.repo.getDriverProfile(user.id) : undefined;
        (0, http_1.sendSuccess)(res, {
            user: safeUser,
            ...(driverProfile ? { driver_profile: driverProfile } : {}),
        });
    }
    catch (err) {
        next(err);
    }
});
const googleAuthSchema = zod_1.z.object({
    id_token: zod_1.z.string().min(10),
    role: zod_1.z.enum(['customer', 'driver']).default('customer'),
});
exports.authRouter.post('/google', (0, validate_1.validateBody)(googleAuthSchema), async (req, res, next) => {
    try {
        const { id_token, role } = req.body;
        let email;
        let name;
        try {
            const gRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(id_token)}`, { signal: AbortSignal.timeout(8_000) });
            if (!gRes.ok) {
                throw new http_1.AppError(401, 'INVALID_GOOGLE_TOKEN', 'Google ID token verification failed');
            }
            const payload = (await gRes.json());
            const validIssuer = !payload.iss ||
                payload.iss === 'https://accounts.google.com' ||
                payload.iss === 'accounts.google.com';
            if (!validIssuer) {
                throw new http_1.AppError(401, 'INVALID_GOOGLE_TOKEN', 'Google ID token issuer mismatch');
            }
            if (payload.exp !== undefined) {
                const expSec = Number(payload.exp);
                if (!Number.isFinite(expSec) || expSec * 1000 <= Date.now()) {
                    throw new http_1.AppError(401, 'GOOGLE_TOKEN_EXPIRED', 'Google ID token has expired');
                }
            }
            if (env_1.ENV.GOOGLE_CLIENT_IDS.length > 0 && (!payload.aud || !env_1.ENV.GOOGLE_CLIENT_IDS.includes(payload.aud))) {
                throw new http_1.AppError(401, 'INVALID_GOOGLE_AUDIENCE', 'Google ID token audience mismatch');
            }
            const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
            if (!payload.email || !emailVerified) {
                throw new http_1.AppError(401, 'GOOGLE_EMAIL_UNVERIFIED', 'Google account email is not verified');
            }
            email = payload.email;
            name = payload.name?.trim() || 'Google User';
        }
        catch (err) {
            if (err instanceof http_1.AppError) {
                throw err;
            }
            throw new http_1.AppError(401, 'INVALID_GOOGLE_TOKEN', 'Google ID token verification failed');
        }
        let user = await repository_1.repo.findUserByEmail(email);
        if (!user) {
            user = await repository_1.repo.createUser({
                role,
                full_name: name,
                email,
                phone: null,
                preferred_language: 'en',
            });
        }
        const accessToken = (0, auth_1.signAccessToken)(user);
        const refreshToken = (0, auth_1.signRefreshToken)(user);
        await repository_1.repo.saveRefreshToken(user.id, hashToken(refreshToken), new Date(Date.now() + 30 * 86400_000).toISOString());
        const driverProfile = role === 'driver' ? await repository_1.repo.getDriverProfile(user.id) : undefined;
        const { password_hash: _ph, ...safeUser } = user;
        (0, http_1.sendSuccess)(res, {
            access_token: accessToken,
            refresh_token: refreshToken,
            user: {
                ...safeUser,
                ...(driverProfile ? { driver_profile: driverProfile } : {}),
            },
        });
    }
    catch (err) {
        next(err);
    }
});
// ── Separate Admin Authentication ────────────────────────
const adminLoginSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(6),
});
exports.adminAuthRouter.post('/login', (0, validate_1.validateBody)(adminLoginSchema), async (req, res, next) => {
    try {
        const { email, password } = req.body;
        const admin = await repository_1.repo.findAdminByEmail(email);
        if (!admin || !admin.password_hash) {
            throw new http_1.AppError(401, 'INVALID_CREDENTIALS', 'Invalid admin email or password');
        }
        const valid = await bcryptjs_1.default.compare(password, admin.password_hash);
        if (!valid) {
            throw new http_1.AppError(401, 'INVALID_CREDENTIALS', 'Invalid admin email or password');
        }
        if (admin.is_blocked) {
            throw new http_1.AppError(403, 'ACCOUNT_BLOCKED', 'Admin account is disabled');
        }
        await repository_1.repo.updateUser(admin.id, { last_login_at: new Date().toISOString() });
        const accessToken = (0, auth_1.signAccessToken)(admin);
        const refreshToken = (0, auth_1.signRefreshToken)(admin);
        await repository_1.repo.saveRefreshToken(admin.id, hashToken(refreshToken), new Date(Date.now() + 30 * 86400_000).toISOString());
        (0, http_1.sendSuccess)(res, {
            access_token: accessToken,
            refresh_token: refreshToken,
            token: accessToken, // compatibility with adminApi.ts
            admin: {
                id: admin.id,
                role: admin.role,
                full_name: admin.full_name,
                email: admin.email,
            },
            user: {
                id: admin.id,
                name: admin.full_name,
                email: admin.email,
                role: 'super_admin',
                lastLogin: new Date().toISOString(),
                createdAt: admin.created_at,
            },
        });
    }
    catch (err) {
        next(err);
    }
});
exports.adminAuthRouter.get('/me', auth_1.authenticate, async (req, res, next) => {
    try {
        if (req.user?.role !== 'admin') {
            throw new http_1.AppError(403, 'FORBIDDEN', 'Admin role required');
        }
        const admin = await repository_1.repo.findUserById(req.user.id);
        if (!admin)
            throw new http_1.AppError(404, 'NOT_FOUND', 'Admin not found');
        (0, http_1.sendSuccess)(res, {
            id: admin.id,
            name: admin.full_name,
            email: admin.email,
            role: 'super_admin',
            lastLogin: admin.last_login_at ?? admin.updated_at,
            createdAt: admin.created_at,
        });
    }
    catch (err) {
        next(err);
    }
});
exports.adminAuthRouter.post('/logout', auth_1.authenticate, async (_req, res) => {
    (0, http_1.sendSuccess)(res, { logged_out: true });
});
//# sourceMappingURL=auth.routes.js.map