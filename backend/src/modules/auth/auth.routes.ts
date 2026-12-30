import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { AppError, sendSuccess } from '../../common/http';
import { ENV } from '../../config/env';
import { repo } from '../../db/repository';
import { authenticate, signAccessToken, signRefreshToken } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { otpProvider } from '../notifications/notifyHelper';

export const authRouter = Router();
export const adminAuthRouter = Router();

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

const otpRequestSchema = z.object({
  phone: z.string().min(8).max(20),
  role: z.enum(['customer', 'driver']),
});

authRouter.post(['/otp/request', '/send-otp', '/otp/resend', '/resend-otp'], validateBody(otpRequestSchema), async (req, res, next) => {
  try {
    const { phone, role } = req.body as z.infer<typeof otpRequestSchema>;

    // Rate limiting: max OTP requests per phone per hour
    const recentCount = await repo.countRecentOtps(phone, 3600);
    if (recentCount >= ENV.OTP_MAX_ATTEMPTS * 2) {
      throw new AppError(429, 'OTP_RATE_LIMITED', 'Too many OTP requests. Please try again later.');
    }

    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    const otpHash = await bcrypt.hash(otpCode, 8);
    const expiresAt = new Date(Date.now() + ENV.OTP_EXPIRES_SECONDS * 1000).toISOString();

    await repo.createOtpVerification({
      phone,
      role,
      otp_hash: otpHash,
      expires_at: expiresAt,
      ip_address: req.ip ?? null,
    });

    const dispatchResult = await otpProvider.sendOtp({
      phone,
      otpCode,
      purpose: 'login',
      expiresInMinutes: Math.max(1, Math.round(ENV.OTP_EXPIRES_SECONDS / 60)),
    });

    if (!dispatchResult.delivered) {
      if (dispatchResult.error === 'SMS_PROVIDER_NOT_CONFIGURED') {
        throw new AppError(
          503,
          'SMS_PROVIDER_NOT_CONFIGURED',
          'SMS OTP service is not configured on the server.'
        );
      }
      throw new AppError(
        502,
        'SMS_DELIVERY_FAILED',
        'Failed to deliver OTP via SMS provider. Please try again shortly.'
      );
    }

    const data: Record<string, unknown> = {
      phone,
      expires_in_seconds: ENV.OTP_EXPIRES_SECONDS,
      delivery_provider: dispatchResult.provider,
    };

    // Never expose dev_otp in production responses
    if (ENV.NODE_ENV !== 'production') {
      data.dev_otp = otpCode;
    }

    sendSuccess(res, data, 'OTP dispatched successfully');
  } catch (err) {
    next(err);
  }
});

const otpVerifySchema = z.object({
  phone: z.string().min(8).max(20),
  role: z.enum(['customer', 'driver']),
  otp: z.string().length(6),
  full_name: z.string().min(2).max(120).optional(),
  preferred_language: z.enum(['en', 'hi', 'mr']).optional(),
});

authRouter.post(['/otp/verify', '/verify-otp'], validateBody(otpVerifySchema), async (req, res, next) => {
  try {
    const { phone, role, otp, full_name, preferred_language } = req.body as z.infer<
      typeof otpVerifySchema
    >;

    const record = await repo.getLatestOtp(phone, role);
    if (!record) {
      throw new AppError(400, 'OTP_NOT_FOUND', 'No active OTP found for this phone number');
    }
    if (record.attempts >= ENV.OTP_MAX_ATTEMPTS) {
      throw new AppError(429, 'OTP_MAX_ATTEMPTS', 'Maximum OTP verification attempts exceeded');
    }
    if (new Date(record.expires_at).getTime() <= Date.now()) {
      throw new AppError(400, 'OTP_EXPIRED', 'OTP has expired. Request a new OTP.');
    }

    const match = await bcrypt.compare(otp, record.otp_hash);
    if (!match) {
      await repo.incrementOtpAttempts(record.id);
      throw new AppError(400, 'INVALID_OTP', 'Invalid OTP code');
    }

    await repo.markOtpVerified(record.id);

    let user = await repo.findUserByPhoneAndRole(phone, role);
    if (!user) {
      user = await repo.createUser({
        role,
        full_name: full_name?.trim() || (role === 'driver' ? 'New Driver' : 'New Customer'),
        phone,
        preferred_language: preferred_language ?? 'en',
      });
    } else {
      if (user.is_blocked) {
        throw new AppError(403, 'ACCOUNT_BLOCKED', user.block_reason || 'Account is blocked');
      }
      user =
        (await repo.updateUser(user.id, {
          last_login_at: new Date().toISOString(),
          ...(preferred_language ? { preferred_language } : {}),
        })) ?? user;
    }

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    await repo.saveRefreshToken(
      user.id,
      hashToken(refreshToken),
      new Date(Date.now() + 30 * 86400_000).toISOString()
    );

    const driverProfile = role === 'driver' ? await repo.getDriverProfile(user.id) : undefined;
    const { password_hash: _ph, ...safeUser } = user;

    sendSuccess(res, {
      access_token: accessToken,
      refresh_token: refreshToken,
      user: {
        ...safeUser,
        ...(driverProfile ? { driver_profile: driverProfile } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
});

const registerSchema = z.object({
  full_name: z.string().min(2).max(120),
  identifier: z.string().min(3),
  password: z.string().min(6),
  role: z.enum(['customer', 'driver']),
});

authRouter.post('/register', validateBody(registerSchema), async (req, res, next) => {
  try {
    const { full_name, identifier, password, role } = req.body as z.infer<typeof registerSchema>;
    const isEmail = identifier.includes('@');
    const phone = isEmail ? null : (identifier.startsWith('+') ? identifier : `+91${identifier}`);
    const email = isEmail ? identifier : null;

    const existing = isEmail
      ? await repo.findUserByEmailAndRole(email!, role)
      : await repo.findUserByPhoneAndRole(phone!, role);

    if (existing) {
      throw new AppError(409, 'USER_EXISTS', 'Account already exists with this mobile number or email');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await repo.createUser({
      role,
      full_name,
      phone,
      email,
      password_hash: passwordHash,
      preferred_language: 'en',
    });

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    await repo.saveRefreshToken(
      user.id,
      hashToken(refreshToken),
      new Date(Date.now() + 30 * 86400_000).toISOString()
    );

    const driverProfile = role === 'driver' ? await repo.getDriverProfile(user.id) : undefined;
    const { password_hash: _ph, ...safeUser } = user;

    sendSuccess(res, {
      access_token: accessToken,
      refresh_token: refreshToken,
      user: { ...safeUser, ...(driverProfile ? { driver_profile: driverProfile } : {}) },
    }, 'Account registered successfully', 201);
  } catch (err) {
    next(err);
  }
});

const loginSchema = z.object({
  identifier: z.string().min(3),
  password: z.string().min(1),
  role: z.enum(['customer', 'driver']),
});

authRouter.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const { identifier, password, role } = req.body as z.infer<typeof loginSchema>;
    const isEmail = identifier.includes('@');
    const phone = isEmail ? null : (identifier.startsWith('+') ? identifier : `+91${identifier}`);
    const email = isEmail ? identifier : null;

    let user = isEmail
      ? await repo.findUserByEmailAndRole(email!, role)
      : await repo.findUserByPhoneAndRole(phone!, role);

    if (!user || !user.password_hash) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid mobile/email or password');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid mobile/email or password');
    }

    if (user.is_blocked) {
      throw new AppError(403, 'ACCOUNT_BLOCKED', user.block_reason || 'Account is blocked');
    }

    user = (await repo.updateUser(user.id, { last_login_at: new Date().toISOString() })) ?? user;

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    await repo.saveRefreshToken(
      user.id,
      hashToken(refreshToken),
      new Date(Date.now() + 30 * 86400_000).toISOString()
    );

    const driverProfile = role === 'driver' ? await repo.getDriverProfile(user.id) : undefined;
    const { password_hash: _ph, ...safeUser } = user;

    sendSuccess(res, {
      access_token: accessToken,
      refresh_token: refreshToken,
      user: { ...safeUser, ...(driverProfile ? { driver_profile: driverProfile } : {}) },
    });
  } catch (err) {
    next(err);
  }
});

const forgotPasswordSchema = z.object({
  identifier: z.string().min(3),
});

authRouter.post('/forgot-password', validateBody(forgotPasswordSchema), async (req, res, next) => {
  try {
    sendSuccess(
      res,
      {
        message:
          'For password recovery, please contact 24/7 customer support hotline at +91 9284790415 or email support@smartreturnride.in.',
      },
      'Password recovery info sent'
    );
  } catch (err) {
    next(err);
  }
});

const refreshSchema = z.object({ refresh_token: z.string().min(10) });

authRouter.post('/refresh', validateBody(refreshSchema), async (req, res, next) => {
  try {
    const { refresh_token } = req.body as z.infer<typeof refreshSchema>;
    const tokenHash = hashToken(refresh_token);
    const stored = await repo.findActiveRefreshToken(tokenHash);
    if (!stored) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
    }
    const user = await repo.findUserById(stored.user_id);
    if (!user || user.is_blocked) {
      throw new AppError(403, 'ACCOUNT_UNAVAILABLE', 'Account unavailable');
    }

    await repo.revokeRefreshToken(tokenHash);
    const accessToken = signAccessToken(user);
    const newRefreshToken = signRefreshToken(user);
    await repo.saveRefreshToken(
      user.id,
      hashToken(newRefreshToken),
      new Date(Date.now() + 30 * 86400_000).toISOString()
    );

    sendSuccess(res, { access_token: accessToken, refresh_token: newRefreshToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', authenticate, async (req, res, next) => {
  try {
    const refreshToken = req.body?.refresh_token;
    if (typeof refreshToken === 'string' && refreshToken.length > 0) {
      await repo.revokeRefreshToken(hashToken(refreshToken));
    }
    sendSuccess(res, { logged_out: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await repo.findUserById(req.user!.id);
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    const { password_hash: _ph, ...safeUser } = user;
    const driverProfile =
      user.role === 'driver' ? await repo.getDriverProfile(user.id) : undefined;
    sendSuccess(res, {
      user: safeUser,
      ...(driverProfile ? { driver_profile: driverProfile } : {}),
    });
  } catch (err) {
    next(err);
  }
});

const googleAuthSchema = z.object({
  id_token: z.string().min(10),
  role: z.enum(['customer', 'driver']).default('customer'),
});

authRouter.post('/google', validateBody(googleAuthSchema), async (req, res, next) => {
  try {
    const { id_token, role } = req.body as z.infer<typeof googleAuthSchema>;

    let email: string;
    let name: string;

    try {
      const gRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(id_token)}`,
        { signal: AbortSignal.timeout(8_000) }
      );
      if (!gRes.ok) {
        throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Google ID token verification failed');
      }
      const payload = (await gRes.json()) as {
        email?: string;
        email_verified?: boolean | string;
        name?: string;
        aud?: string;
        iss?: string;
        exp?: string | number;
      };

      const validIssuer =
        !payload.iss ||
        payload.iss === 'https://accounts.google.com' ||
        payload.iss === 'accounts.google.com';
      if (!validIssuer) {
        throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Google ID token issuer mismatch');
      }

      if (payload.exp !== undefined) {
        const expSec = Number(payload.exp);
        if (!Number.isFinite(expSec) || expSec * 1000 <= Date.now()) {
          throw new AppError(401, 'GOOGLE_TOKEN_EXPIRED', 'Google ID token has expired');
        }
      }

      if (ENV.GOOGLE_CLIENT_IDS.length > 0 && (!payload.aud || !ENV.GOOGLE_CLIENT_IDS.includes(payload.aud))) {
        throw new AppError(401, 'INVALID_GOOGLE_AUDIENCE', 'Google ID token audience mismatch');
      }

      const emailVerified =
        payload.email_verified === true || payload.email_verified === 'true';
      if (!payload.email || !emailVerified) {
        throw new AppError(401, 'GOOGLE_EMAIL_UNVERIFIED', 'Google account email is not verified');
      }

      email = payload.email;
      name = payload.name?.trim() || 'Google User';
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Google ID token verification failed');
    }

    let user = await repo.findUserByEmail(email);
    if (!user) {
      user = await repo.createUser({
        role,
        full_name: name,
        email,
        phone: null,
        preferred_language: 'en',
      });
    }

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    await repo.saveRefreshToken(
      user.id,
      hashToken(refreshToken),
      new Date(Date.now() + 30 * 86400_000).toISOString()
    );

    const driverProfile = role === 'driver' ? await repo.getDriverProfile(user.id) : undefined;
    const { password_hash: _ph, ...safeUser } = user;

    sendSuccess(res, {
      access_token: accessToken,
      refresh_token: refreshToken,
      user: {
        ...safeUser,
        ...(driverProfile ? { driver_profile: driverProfile } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ── Separate Admin Authentication ────────────────────────
const adminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

adminAuthRouter.post('/login', validateBody(adminLoginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof adminLoginSchema>;
    const admin = await repo.findAdminByEmail(email);
    if (!admin || !admin.password_hash) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid admin email or password');
    }
    const valid = await bcrypt.compare(password, admin.password_hash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid admin email or password');
    }
    if (admin.is_blocked) {
      throw new AppError(403, 'ACCOUNT_BLOCKED', 'Admin account is disabled');
    }

    await repo.updateUser(admin.id, { last_login_at: new Date().toISOString() });
    const accessToken = signAccessToken(admin);
    const refreshToken = signRefreshToken(admin);
    await repo.saveRefreshToken(
      admin.id,
      hashToken(refreshToken),
      new Date(Date.now() + 30 * 86400_000).toISOString()
    );

    sendSuccess(res, {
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
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.get('/me', authenticate, async (req, res, next) => {
  try {
    if (req.user?.role !== 'admin') {
      throw new AppError(403, 'FORBIDDEN', 'Admin role required');
    }
    const admin = await repo.findUserById(req.user.id);
    if (!admin) throw new AppError(404, 'NOT_FOUND', 'Admin not found');
    sendSuccess(res, {
      id: admin.id,
      name: admin.full_name,
      email: admin.email,
      role: 'super_admin',
      lastLogin: admin.last_login_at ?? admin.updated_at,
      createdAt: admin.created_at,
    });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.post('/logout', authenticate, async (_req, res) => {
  sendSuccess(res, { logged_out: true });
});
