import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateProductionEnv } from '../src/config/env';
import {
  DevOtpProvider,
  UnconfiguredOtpProvider,
  WebhookSmsOtpProvider,
} from '../../notification_service/index';

describe('Phase 1: Production Environment Validation', () => {
  it('passes in non-production environments without production secrets', () => {
    const result = validateProductionEnv({ NODE_ENV: 'development' });
    expect(result.valid).toBe(true);
    expect(result.missingOrInvalid).toHaveLength(0);
  });

  it('fails in production when required secrets are missing or unsafe', () => {
    const result = validateProductionEnv({
      NODE_ENV: 'production',
      USE_IN_MEMORY_DB: 'true',
      DATABASE_URL: '',
      JWT_ACCESS_SECRET: 'dev_jwt_secret_change_in_production_min32chars!!',
      JWT_REFRESH_SECRET: 'short',
    });
    expect(result.valid).toBe(false);
    expect(result.missingOrInvalid).toContain('DATABASE_URL');
    expect(result.missingOrInvalid).toContain('USE_IN_MEMORY_DB (must be false in production)');
    expect(result.missingOrInvalid).toContain('JWT_ACCESS_SECRET');
    expect(result.missingOrInvalid).toContain('JWT_REFRESH_SECRET');
  });

  it('passes in production when required strong secrets are present and emits safe warnings', () => {
    const result = validateProductionEnv({
      NODE_ENV: 'production',
      USE_IN_MEMORY_DB: 'false',
      DATABASE_URL: 'postgresql://db-user:redacted@db.internal:5432/smart_return_ride',
      JWT_ACCESS_SECRET: 'a'.repeat(48),
      JWT_REFRESH_SECRET: 'b'.repeat(48),
      ADMIN_BOOTSTRAP_PASSWORD: 'StrongUniqueAdminPassword#99',
      CORS_ORIGIN: 'https://admin.example.com',
      GOOGLE_CLIENT_ID: '123456.apps.googleusercontent.com',
    });
    expect(result.valid).toBe(true);
    expect(result.missingOrInvalid).toHaveLength(0);
    expect(result.warnings).toHaveLength(0);
  });
});

describe('Phase 1: OTP Provider Delivery, Timeout & Log Redaction', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.NODE_ENV;
  });

  it('UnconfiguredOtpProvider never reports delivered=true', async () => {
    const provider = new UnconfiguredOtpProvider('missing creds');
    const res = await provider.sendOtp({
      phone: '+919876543210',
      otpCode: '654321',
      expiresInMinutes: 5,
      purpose: 'login',
    });
    expect(res.delivered).toBe(false);
    expect(res.error).toBe('SMS_PROVIDER_NOT_CONFIGURED');
  });

  it('DevOtpProvider refuses to operate when NODE_ENV=production', async () => {
    process.env.NODE_ENV = 'production';
    const provider = new DevOtpProvider();
    const res = await provider.sendOtp({
      phone: '+919876543210',
      otpCode: '654321',
      expiresInMinutes: 5,
      purpose: 'login',
    });
    expect(res.delivered).toBe(false);
    expect(res.error).toBe('DEV_OTP_DISABLED_IN_PRODUCTION');
  });

  it('WebhookSmsOtpProvider returns delivered=true on 2xx success JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ delivered: true, messageId: 'sms-123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const provider = new WebhookSmsOtpProvider('https://sms.example.test/send', 'test-key', 10000);
    const res = await provider.sendOtp({
      phone: '+919876543210',
      otpCode: '112233',
      expiresInMinutes: 5,
      purpose: 'login',
    });
    expect(res.delivered).toBe(true);
    expect(res.messageId).toBe('sms-123');
  });

  it('WebhookSmsOtpProvider returns delivered=false on HTTP 500 without logging OTP code', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('gateway error', { status: 500 })
    );
    const provider = new WebhookSmsOtpProvider('https://sms.example.test/send', 'test-key', 10000);
    const res = await provider.sendOtp({
      phone: '+919876543210',
      otpCode: '998877',
      expiresInMinutes: 5,
      purpose: 'login',
    });
    expect(res.delivered).toBe(false);
    expect(res.error).toBe('WEBHOOK_HTTP_500');
    const loggedText = warnSpy.mock.calls.flat().join(' ');
    expect(loggedText).not.toContain('998877');
    expect(loggedText).not.toContain('9876543210');
  });

  it('WebhookSmsOtpProvider detects explicit delivery rejection in 200 JSON body', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ delivered: false, status: 'failed' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const provider = new WebhookSmsOtpProvider('https://sms.example.test/send', 'test-key', 10000);
    const res = await provider.sendOtp({
      phone: '+919876543210',
      otpCode: '445566',
      expiresInMinutes: 5,
      purpose: 'login',
    });
    expect(res.delivered).toBe(false);
    expect(res.error).toBe('WEBHOOK_DELIVERY_REJECTED');
  });

  it('WebhookSmsOtpProvider handles timeout safely without leaking OTP code', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const timeoutErr = new Error('The operation timed out');
    timeoutErr.name = 'TimeoutError';
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(timeoutErr);

    const provider = new WebhookSmsOtpProvider('https://sms.example.test/send', 'test-key', 10000);
    const res = await provider.sendOtp({
      phone: '+919876543210',
      otpCode: '334455',
      expiresInMinutes: 5,
      purpose: 'login',
    });
    expect(res.delivered).toBe(false);
    expect(res.error).toBe('SMS_PROVIDER_TIMEOUT');
    expect(warnSpy.mock.calls.flat().join(' ')).not.toContain('334455');
  });
});
