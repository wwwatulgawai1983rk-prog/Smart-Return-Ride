import { ENV } from '../../config/env';
import { repo } from '../../db/repository';
import { wsHub } from '../../ws/wsServer';
import {
  DevOtpProvider,
  FcmPushService,
  OtpProvider,
  WebhookSmsOtpProvider,
  WhatsAppWebhookAdapter,
} from '../../../../notification_service/index';

export function createOtpProvider(): OtpProvider {
  const smsUrl = ENV.SMS_OTP_WEBHOOK_URL.trim();
  const smsKey = ENV.SMS_OTP_API_KEY.trim();
  const isPlaceholder = (value: string): boolean => {
    const normalized = value.toLowerCase();
    return (
      normalized.includes('placeholder') ||
      normalized.includes('your_') ||
      normalized.includes('changeme')
    );
  };

  if (smsUrl && smsKey && !isPlaceholder(smsUrl) && !isPlaceholder(smsKey)) {
    return new WebhookSmsOtpProvider(smsUrl, smsKey);
  }
  if (ENV.NODE_ENV === 'production') {
    throw new Error(
      'SMS_OTP_WEBHOOK_URL and SMS_OTP_API_KEY must be configured in production'
    );
  }
  return new DevOtpProvider();
}

export const otpProvider = createOtpProvider();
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
