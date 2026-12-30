import { ENV } from '../../config/env';
import { repo } from '../../db/repository';
import { wsHub } from '../../ws/wsServer';
import {
  DevOtpProvider,
  FcmPushService,
  Msg91SmsOtpProvider,
  OtpProvider,
  TwoFactorSmsOtpProvider,
  UnconfiguredOtpProvider,
  WebhookSmsOtpProvider,
  WhatsAppWebhookAdapter,
} from '../../../../notification_service/index';

export interface OtpProviderStatus {
  configured: boolean;
  provider: string;
  mode: 'production' | 'development' | 'test';
  issue?: string;
}

function isPlaceholder(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return (
    !normalized ||
    normalized.includes('placeholder') ||
    normalized.includes('your_') ||
    normalized.includes('changeme') ||
    normalized.includes('dev_sms_key')
  );
}

function resolveOtpProviderConfig(): { provider: OtpProvider; status: OtpProviderStatus } {
  const mode = ENV.NODE_ENV;
  const selected = (ENV.SMS_OTP_PROVIDER || 'auto').toLowerCase();

  const smsUrl = ENV.SMS_OTP_WEBHOOK_URL.trim();
  const smsKey = ENV.SMS_OTP_API_KEY.trim();
  const webhookReady = Boolean(smsUrl && smsKey && !isPlaceholder(smsUrl) && !isPlaceholder(smsKey));

  const msg91Key = ENV.MSG91_AUTH_KEY.trim();
  const msg91Template = ENV.MSG91_TEMPLATE_ID.trim();
  const msg91Ready = Boolean(
    msg91Key && msg91Template && !isPlaceholder(msg91Key) && !isPlaceholder(msg91Template)
  );

  const twoFactorKey = ENV.TWOFACTOR_API_KEY.trim();
  const twoFactorReady = Boolean(twoFactorKey && !isPlaceholder(twoFactorKey));

  if ((selected === 'msg91' || selected === 'auto') && msg91Ready) {
    const provider = new Msg91SmsOtpProvider(
      msg91Key,
      msg91Template,
      ENV.MSG91_SENDER_ID || undefined
    );
    return {
      provider,
      status: { configured: true, provider: provider.name, mode },
    };
  }

  if ((selected === 'twofactor' || selected === '2factor' || selected === 'auto') && twoFactorReady) {
    const provider = new TwoFactorSmsOtpProvider(twoFactorKey);
    return {
      provider,
      status: { configured: true, provider: provider.name, mode },
    };
  }

  if ((selected === 'webhook' || selected === 'auto') && webhookReady) {
    const provider = new WebhookSmsOtpProvider(smsUrl, smsKey);
    return {
      provider,
      status: { configured: true, provider: provider.name, mode },
    };
  }

  if (mode === 'production') {
    const reason =
      selected === 'msg91'
        ? 'MSG91_AUTH_KEY and MSG91_TEMPLATE_ID must be configured in production'
        : selected === 'twofactor' || selected === '2factor'
          ? 'TWOFACTOR_API_KEY must be configured in production'
          : 'SMS_OTP_WEBHOOK_URL and SMS_OTP_API_KEY (or MSG91/2Factor credentials) must be configured in production';
    return {
      provider: new UnconfiguredOtpProvider(reason),
      status: {
        configured: false,
        provider: 'unconfigured-sms-provider',
        mode,
        issue: 'SMS_PROVIDER_NOT_CONFIGURED',
      },
    };
  }

  const devProvider = new DevOtpProvider();
  return {
    provider: devProvider,
    status: { configured: true, provider: devProvider.name, mode },
  };
}

const resolvedOtp = resolveOtpProviderConfig();

export function createOtpProvider(): OtpProvider {
  return resolvedOtp.provider;
}

export function getOtpProviderStatus(): OtpProviderStatus {
  return resolvedOtp.status;
}

export const otpProvider = resolvedOtp.provider;
export const fcmService = new FcmPushService({
  serverKey: ENV.FCM_SERVER_KEY,
  nodeEnv: ENV.NODE_ENV,
});
export const whatsappService = new WhatsAppWebhookAdapter({
  webhookUrl: ENV.WHATSAPP_WEBHOOK_URL,
  authToken: ENV.WHATSAPP_WEBHOOK_TOKEN,
});

export async function notifyUser(input: {
  userId: string;
  title: string;
  body: string;
  notificationType: string;
  referenceType?: string;
  referenceId?: string;
}): Promise<void> {
  const notif = await repo.createNotification({
    user_id: input.userId,
    title: input.title,
    body: input.body,
    notification_type: input.notificationType,
    reference_type: input.referenceType ?? null,
    reference_id: input.referenceId ?? null,
  });

  wsHub.emitToUsers([input.userId], 'notification:new', { notification: notif });

  const user = await repo.findUserById(input.userId);
  if (user?.fcm_token) {
    await fcmService.sendPush({
      userId: input.userId,
      fcmToken: user.fcm_token,
      title: input.title,
      body: input.body,
      data: {
        notification_type: input.notificationType,
        ...(input.referenceId ? { reference_id: input.referenceId } : {}),
      },
    });
  }
}
