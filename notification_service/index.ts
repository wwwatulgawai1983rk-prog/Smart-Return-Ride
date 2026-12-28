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

export class DevOtpProvider implements OtpProvider {
  name = 'dev-console-otp-provider';

  async sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult> {
    console.info(
      `[OTP][dev-fallback] phone=${payload.phone} purpose=${payload.purpose} expires=${payload.expiresInMinutes}m code=${payload.otpCode}`
    );
    return {
      delivered: true,
      provider: this.name,
      messageId: `dev_otp_${Date.now()}`,
    };
  }
}

export class Msg91SmsOtpProvider implements OtpProvider {
  name = 'msg91-sms-provider';

  constructor(
    private readonly authKey: string,
    private readonly templateId: string,
    private readonly senderId?: string
  ) {}

  async sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult> {
    try {
      const cleanPhone = payload.phone.replace(/[^0-9]/g, '');
      const url = `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(
        this.templateId
      )}&mobile=${encodeURIComponent(cleanPhone)}&otp=${encodeURIComponent(payload.otpCode)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          authkey: this.authKey,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(2000),
      });
      return {
        delivered: response.ok,
        provider: this.name,
      };
    } catch (e) {
      return {
        delivered: false,
        provider: this.name,
        error: (e as Error).message,
      };
    }
  }
}

export class TwoFactorSmsOtpProvider implements OtpProvider {
  name = '2factor-sms-provider';

  constructor(private readonly apiKey: string) {}

  async sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult> {
    try {
      const cleanPhone = payload.phone.replace(/[^0-9]/g, '');
      const url = `https://2factor.in/API/V1/${encodeURIComponent(
        this.apiKey
      )}/SMS/${encodeURIComponent(cleanPhone)}/${encodeURIComponent(payload.otpCode)}/AUTOGEN`;
      const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
      return {
        delivered: response.ok,
        provider: this.name,
      };
    } catch (e) {
      return {
        delivered: false,
        provider: this.name,
        error: (e as Error).message,
      };
    }
  }
}

export class WebhookSmsOtpProvider implements OtpProvider {
  name = 'webhook-sms-provider';

  constructor(
    private readonly gatewayUrl: string,
    private readonly apiKey: string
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
        signal: AbortSignal.timeout(2000),
      });
      if (!response.ok) {
        console.warn(`[SMS Gateway Warning] Webhook returned status ${response.status}. OTP generated on server: ${payload.otpCode}`);
      }
      return {
        delivered: response.ok,
        provider: this.name,
      };
    } catch (e) {
      console.warn(`[SMS Gateway Warning] Cannot reach SMS webhook. OTP generated on server: ${payload.otpCode}`);
      return {
        delivered: false,
        provider: this.name,
      };
    }
  }
}

export class FcmPushService {
  constructor(private readonly fcmServerKey?: string | { serverKey?: string; nodeEnv?: string }) {}

  get isConfigured(): boolean {
    const key = typeof this.fcmServerKey === 'string' ? this.fcmServerKey : this.fcmServerKey?.serverKey;
    return Boolean(
      key &&
        !key.includes('placeholder') &&
        !key.includes('your_')
    );
  }

  async sendPushNotification(payload: PushNotificationPayload): Promise<{ delivered: boolean; provider: string; error?: string }> {
    const key = typeof this.fcmServerKey === 'string' ? this.fcmServerKey : this.fcmServerKey?.serverKey;
    if (!this.isConfigured || !payload.fcmToken) {
      console.info(
        `[FCM Push][simulated] userId=${payload.userId} title="${payload.title}" body="${payload.body}"`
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
        signal: AbortSignal.timeout(2000),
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

  async sendPush(payload: PushNotificationPayload): Promise<{ delivered: boolean; provider: string; error?: string }> {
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
      console.info(
        `[WhatsApp][simulated] phone=${phone} template=${templateName} params=${parameters.join(',')}`
      );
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
        signal: AbortSignal.timeout(2000),
      });
      return { delivered: res.ok };
    } catch (e) {
      return { delivered: false, error: (e as Error).message };
    }
  }
}
