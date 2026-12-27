export interface OtpDispatchPayload {
  phone: string;
  otpCode: string;
  purpose: 'login' | 'register' | 'verification';
  expiresInMinutes: number;
}

export interface OtpDispatchResult {
  delivered: boolean;
  provider: string;
  messageId?: string;
}

export interface OtpProvider {
  readonly name: string;
  sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult>;
}

export class DevOtpProvider implements OtpProvider {
  readonly name = 'dev-console-otp';
  public readonly sentLog: Array<OtpDispatchPayload & { sentAt: string }> = [];

  async sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult> {
    this.sentLog.push({ ...payload, sentAt: new Date().toISOString() });
    if (process.env.NODE_ENV !== 'test') {
      console.info(
        `[OTP][dev-fallback] phone=${payload.phone} purpose=${payload.purpose} expires=${payload.expiresInMinutes}m`
      );
    }
    return {
      delivered: true,
      provider: this.name,
      messageId: `dev_otp_${Date.now()}`,
    };
  }
}

export class WebhookSmsOtpProvider implements OtpProvider {
  readonly name = 'sms-gateway-webhook';
  constructor(
    private readonly gatewayUrl: string,
    private readonly apiKey: string
  ) {}

  async sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult> {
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
    });
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`SMS OTP delivery failed (${response.status}): ${errText}`);
    }
    const data = (await response.json().catch(() => ({}))) as { messageId?: string };
    return {
      delivered: true,
      provider: this.name,
      messageId: data.messageId,
    };
  }
}

export interface PushMessagePayload {
  fcmToken: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface PushDeliveryResult {
  delivered: boolean;
  provider: 'fcm' | 'dev-fallback';
  messageId?: string;
  error?: string;
}

export class FcmPushService {
  private readonly serverKey: string | undefined;
  private readonly nodeEnv: string;
  public readonly devLog: Array<PushMessagePayload & { sentAt: string }> = [];

  constructor(options?: { serverKey?: string; nodeEnv?: string }) {
    this.serverKey = options?.serverKey ?? process.env.FCM_SERVER_KEY;
    this.nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  }

  get isConfigured(): boolean {
    if (!this.serverKey) return false;
    const lower = this.serverKey.trim().toLowerCase();
    return (
      lower.length > 15 &&
      !lower.includes('placeholder') &&
      !lower.includes('your_') &&
      !lower.includes('changeme')
    );
  }

  async sendPush(payload: PushMessagePayload): Promise<PushDeliveryResult> {
    if (!payload.fcmToken) {
      return { delivered: false, provider: this.isConfigured ? 'fcm' : 'dev-fallback', error: 'Missing FCM token' };
    }

    if (this.isConfigured && this.serverKey) {
      const response = await fetch('https://fcm.googleapis.com/fcm/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `key=${this.serverKey}`,
        },
        body: JSON.stringify({
          to: payload.fcmToken,
          notification: {
            title: payload.title,
            body: payload.body,
          },
          data: payload.data ?? {},
        }),
      });
      if (!response.ok) {
        const text = await response.text();
        return { delivered: false, provider: 'fcm', error: `FCM ${response.status}: ${text}` };
      }
      const resData = (await response.json().catch(() => ({}))) as { message_id?: string };
      return {
        delivered: true,
        provider: 'fcm',
        messageId: resData.message_id ? String(resData.message_id) : undefined,
      };
    }

    if (this.nodeEnv === 'production') {
      return {
        delivered: false,
        provider: 'fcm',
        error: 'FCM_SERVER_KEY is not configured in production',
      };
    }

    this.devLog.push({ ...payload, sentAt: new Date().toISOString() });
    return {
      delivered: true,
      provider: 'dev-fallback',
      messageId: `dev_fcm_${Date.now()}`,
    };
  }
}

export interface WhatsAppNotificationPayload {
  phone: string;
  templateName: string;
  variables: Record<string, string>;
}

export class WhatsAppWebhookAdapter {
  private readonly webhookUrl: string | undefined;
  private readonly authToken: string | undefined;

  constructor(options?: { webhookUrl?: string; authToken?: string }) {
    this.webhookUrl = options?.webhookUrl ?? process.env.WHATSAPP_WEBHOOK_URL;
    this.authToken = options?.authToken ?? process.env.WHATSAPP_WEBHOOK_TOKEN;
  }

  get isEnabled(): boolean {
    return Boolean(
      this.webhookUrl &&
        !this.webhookUrl.toLowerCase().includes('placeholder') &&
        this.webhookUrl.startsWith('http')
    );
  }

  async sendTemplate(payload: WhatsAppNotificationPayload): Promise<{ sent: boolean; skipped?: boolean }> {
    if (!this.isEnabled || !this.webhookUrl) {
      return { sent: false, skipped: true };
    }
    const response = await fetch(this.webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    return { sent: response.ok };
  }
}

export function createOtpProvider(): OtpProvider {
  const smsUrl = process.env.SMS_OTP_WEBHOOK_URL;
  const smsKey = process.env.SMS_OTP_API_KEY;
  if (
    smsUrl &&
    smsKey &&
    !smsUrl.toLowerCase().includes('placeholder') &&
    !smsKey.toLowerCase().includes('placeholder')
  ) {
    return new WebhookSmsOtpProvider(smsUrl, smsKey);
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SMS_OTP_WEBHOOK_URL and SMS_OTP_API_KEY must be configured in production');
  }
  return new DevOtpProvider();
}
