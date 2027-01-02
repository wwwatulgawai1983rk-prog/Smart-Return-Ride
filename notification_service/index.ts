export type NotificationPurpose = 'otp' | 'login' | 'booking_request' | 'booking_status' | 'general';

export interface OtpDispatchPayload {
  phone: string;
  otpCode: string;
  expiresInMinutes: number;
  purpose: NotificationPurpose;
}

export interface OtpDispatchResult {
  delivered: boolean;
  provider: string;
  messageId?: string;
  error?: string;
  statusCode?: number;
}

export interface PushNotificationPayload {
  userId: string;
  fcmToken?: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface OtpProvider {
  name: string;
  sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult>;
}

const DEFAULT_SMS_TIMEOUT_MS = 10_000;

function maskPhone(phone: string): string {
  const clean = phone.trim();
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(Math.max(0, clean.length - 4))}${clean.slice(-4)}`;
}

export class DevOtpProvider implements OtpProvider {
  name = 'dev-console-otp-provider';

  async sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult> {
    if (process.env.NODE_ENV === 'production') {
      return {
        delivered: false,
        provider: this.name,
        error: 'DEV_OTP_DISABLED_IN_PRODUCTION',
      };
    }
    console.info(
      `[OTP][dev-fallback] phone=${maskPhone(payload.phone)} purpose=${payload.purpose} expires=${payload.expiresInMinutes}m (OTP code redacted from logs)`
    );
    return {
      delivered: true,
      provider: this.name,
      messageId: `dev_otp_${Date.now()}`,
    };
  }
}

export class UnconfiguredOtpProvider implements OtpProvider {
  name = 'unconfigured-sms-provider';

  constructor(private readonly reason = 'SMS OTP provider is not configured') {}

  async sendOtp(_payload: OtpDispatchPayload): Promise<OtpDispatchResult> {
    console.error(`[SMS OTP Error] ${this.reason}`);
    return {
      delivered: false,
      provider: this.name,
      error: 'SMS_PROVIDER_NOT_CONFIGURED',
    };
  }
}

export class Msg91SmsOtpProvider implements OtpProvider {
  name = 'msg91-sms-provider';

  constructor(
    private readonly authKey: string,
    private readonly templateId: string,
    private readonly senderId?: string,
    private readonly timeoutMs: number = DEFAULT_SMS_TIMEOUT_MS
  ) {}

  async sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult> {
    try {
      const cleanPhone = payload.phone.replace(/[^0-9]/g, '');
      const senderParam = this.senderId
        ? `&sender=${encodeURIComponent(this.senderId)}`
        : '';
      const url = `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(
        this.templateId
      )}&mobile=${encodeURIComponent(cleanPhone)}&otp=${encodeURIComponent(
        payload.otpCode
      )}${senderParam}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          authkey: this.authKey,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!response.ok) {
        console.warn(
          `[SMS OTP Warning] MSG91 returned HTTP ${response.status} for ${maskPhone(payload.phone)}`
        );
        return {
          delivered: false,
          provider: this.name,
          statusCode: response.status,
          error: `MSG91_HTTP_${response.status}`,
        };
      }
      // Verify MSG91 JSON semantics when present (type === 'error' indicates rejection)
      let messageId: string | undefined;
      try {
        const body = (await response.json()) as { type?: string; message?: string; request_id?: string };
        if (body.type === 'error') {
          console.warn(
            `[SMS OTP Warning] MSG91 rejected request for ${maskPhone(payload.phone)}`
          );
          return {
            delivered: false,
            provider: this.name,
            statusCode: response.status,
            error: 'MSG91_PROVIDER_REJECTED',
          };
        }
        messageId = body.request_id ?? body.message;
      } catch {
        // Non-JSON 2xx response accepted by HTTP status
      }
      return {
        delivered: true,
        provider: this.name,
        statusCode: response.status,
        messageId,
      };
    } catch (e) {
      const err = e as Error;
      const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
      console.warn(
        `[SMS OTP Warning] MSG91 ${isTimeout ? 'timeout' : 'request error'} for ${maskPhone(payload.phone)}`
      );
      return {
        delivered: false,
        provider: this.name,
        error: isTimeout ? 'SMS_PROVIDER_TIMEOUT' : 'SMS_PROVIDER_REQUEST_ERROR',
      };
    }
  }
}

export class TwoFactorSmsOtpProvider implements OtpProvider {
  name = '2factor-sms-provider';

  constructor(
    private readonly apiKey: string,
    private readonly timeoutMs: number = DEFAULT_SMS_TIMEOUT_MS
  ) {}

  async sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult> {
    try {
      const cleanPhone = payload.phone.replace(/[^0-9]/g, '');
      const url = `https://2factor.in/API/V1/${encodeURIComponent(
        this.apiKey
      )}/SMS/${encodeURIComponent(cleanPhone)}/${encodeURIComponent(payload.otpCode)}`;
      const response = await fetch(url, { signal: AbortSignal.timeout(this.timeoutMs) });
      if (!response.ok) {
        console.warn(
          `[SMS OTP Warning] 2Factor returned HTTP ${response.status} for ${maskPhone(payload.phone)}`
        );
        return {
          delivered: false,
          provider: this.name,
          statusCode: response.status,
          error: `TWOFACTOR_HTTP_${response.status}`,
        };
      }
      let messageId: string | undefined;
      try {
        const body = (await response.json()) as { Status?: string; Details?: string };
        if (body.Status && body.Status.toLowerCase() !== 'success') {
          console.warn(
            `[SMS OTP Warning] 2Factor rejected request for ${maskPhone(payload.phone)}`
          );
          return {
            delivered: false,
            provider: this.name,
            statusCode: response.status,
            error: 'TWOFACTOR_PROVIDER_REJECTED',
          };
        }
        messageId = body.Details;
      } catch {
        // Non-JSON 2xx response
      }
      return {
        delivered: true,
        provider: this.name,
        statusCode: response.status,
        messageId,
      };
    } catch (e) {
      const err = e as Error;
      const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
      console.warn(
        `[SMS OTP Warning] 2Factor ${isTimeout ? 'timeout' : 'request error'} for ${maskPhone(payload.phone)}`
      );
      return {
        delivered: false,
        provider: this.name,
        error: isTimeout ? 'SMS_PROVIDER_TIMEOUT' : 'SMS_PROVIDER_REQUEST_ERROR',
      };
    }
  }
}

export class WebhookSmsOtpProvider implements OtpProvider {
  name = 'webhook-sms-provider';

  constructor(
    private readonly gatewayUrl: string,
    private readonly apiKey: string,
    private readonly timeoutMs: number = DEFAULT_SMS_TIMEOUT_MS
  ) {}

  async sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult> {
    try {
      const response = await fetch(this.gatewayUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          to: payload.phone,
          message: `Your Smart Return Ride OTP is ${payload.otpCode}. Valid for ${payload.expiresInMinutes} minutes. Do not share with anyone.`,
          purpose: payload.purpose,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!response.ok) {
        console.warn(
          `[SMS OTP Warning] Webhook returned HTTP ${response.status} for ${maskPhone(payload.phone)}`
        );
        return {
          delivered: false,
          provider: this.name,
          statusCode: response.status,
          error: `WEBHOOK_HTTP_${response.status}`,
        };
      }
      // Inspect JSON delivery status if the webhook reports an explicit failure
      let messageId: string | undefined;
      try {
        const data = (await response.json()) as {
          delivered?: boolean;
          success?: boolean;
          status?: string;
          messageId?: string;
          id?: string;
        };
        if (
          data.delivered === false ||
          data.success === false ||
          (typeof data.status === 'string' &&
            ['failed', 'error', 'rejected'].includes(data.status.toLowerCase()))
        ) {
          console.warn(
            `[SMS OTP Warning] Webhook reported delivery failure for ${maskPhone(payload.phone)}`
          );
          return {
            delivered: false,
            provider: this.name,
            statusCode: response.status,
            error: 'WEBHOOK_DELIVERY_REJECTED',
          };
        }
        messageId = data.messageId ?? data.id;
      } catch {
        // Provider returned empty or plain-text 2xx response
      }
      return {
        delivered: true,
        provider: this.name,
        statusCode: response.status,
        messageId,
      };
    } catch (e) {
      const err = e as Error;
      const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
      console.warn(
        `[SMS OTP Warning] Webhook ${isTimeout ? 'timeout' : 'unreachable'} for ${maskPhone(payload.phone)}`
      );
      return {
        delivered: false,
        provider: this.name,
        error: isTimeout ? 'SMS_PROVIDER_TIMEOUT' : 'SMS_PROVIDER_UNREACHABLE',
      };
    }
  }
}

export class FcmPushService {
  constructor(private readonly fcmServerKey?: string | { serverKey?: string; nodeEnv?: string }) {}

  get isConfigured(): boolean {
    const key = typeof this.fcmServerKey === 'string' ? this.fcmServerKey : this.fcmServerKey?.serverKey;
    return Boolean(key && !key.includes('placeholder') && !key.includes('your_'));
  }

  async sendPushNotification(
    payload: PushNotificationPayload
  ): Promise<{ delivered: boolean; provider: string; error?: string }> {
    const key = typeof this.fcmServerKey === 'string' ? this.fcmServerKey : this.fcmServerKey?.serverKey;
    if (!this.isConfigured || !payload.fcmToken) {
      console.info(
        `[FCM Push][simulated] userId=${payload.userId} title="${payload.title}"`
      );
      return {
        delivered: false,
        provider: this.isConfigured ? 'fcm' : 'dev-fallback',
        error: 'Missing FCM server key or user FCM token',
      };
    }

    try {
      const res = await fetch('https://fcm.googleapis.com/fcm/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `key=${key}`,
        },
        body: JSON.stringify({
          to: payload.fcmToken,
          notification: { title: payload.title, body: payload.body },
          data: payload.data ?? {},
        }),
        signal: AbortSignal.timeout(5_000),
      });
      return {
        delivered: res.ok,
        provider: 'fcm',
        error: res.ok ? undefined : `FCM HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        delivered: false,
        provider: 'fcm',
        error: (err as Error).message,
      };
    }
  }

  async sendPush(
    payload: PushNotificationPayload
  ): Promise<{ delivered: boolean; provider: string; error?: string }> {
    return this.sendPushNotification(payload);
  }
}

export class WhatsAppWebhookAdapter {
  constructor(
    private readonly options?: string | { webhookUrl?: string; authToken?: string },
    private readonly token?: string
  ) {}

  async sendTemplateMessage(
    phone: string,
    templateName: string,
    parameters: string[]
  ): Promise<{ delivered: boolean; error?: string }> {
    const url = typeof this.options === 'string' ? this.options : this.options?.webhookUrl;
    const authTok = typeof this.options === 'string' ? this.token : this.options?.authToken;

    if (!url) {
      console.info(`[WhatsApp][simulated] phone=${maskPhone(phone)} template=${templateName}`);
      return { delivered: false, error: 'WhatsApp webhook URL not configured' };
    }

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authTok ? { Authorization: `Bearer ${authTok}` } : {}),
        },
        body: JSON.stringify({ phone, templateName, parameters }),
        signal: AbortSignal.timeout(5_000),
      });
      return { delivered: res.ok };
    } catch (e) {
      return { delivered: false, error: (e as Error).message };
    }
  }
}
