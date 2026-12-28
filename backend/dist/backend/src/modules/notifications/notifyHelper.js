"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.whatsappService = exports.fcmService = exports.otpProvider = void 0;
exports.createOtpProvider = createOtpProvider;
exports.notifyUser = notifyUser;
const env_1 = require("../../config/env");
const repository_1 = require("../../db/repository");
const wsServer_1 = require("../../ws/wsServer");
const index_1 = require("../../../../notification_service/index");
function createOtpProvider() {
    const smsUrl = env_1.ENV.SMS_OTP_WEBHOOK_URL.trim();
    const smsKey = env_1.ENV.SMS_OTP_API_KEY.trim();
    const isPlaceholder = (value) => {
        const normalized = value.toLowerCase();
        return (normalized.includes('placeholder') ||
            normalized.includes('your_') ||
            normalized.includes('changeme'));
    };
    if (smsUrl && smsKey && !isPlaceholder(smsUrl) && !isPlaceholder(smsKey)) {
        return new index_1.WebhookSmsOtpProvider(smsUrl, smsKey);
    }
    if (env_1.ENV.NODE_ENV === 'production') {
        throw new Error('SMS_OTP_WEBHOOK_URL and SMS_OTP_API_KEY must be configured in production');
    }
    return new index_1.DevOtpProvider();
}
exports.otpProvider = createOtpProvider();
exports.fcmService = new index_1.FcmPushService({
    serverKey: env_1.ENV.FCM_SERVER_KEY,
    nodeEnv: env_1.ENV.NODE_ENV,
});
exports.whatsappService = new index_1.WhatsAppWebhookAdapter({
    webhookUrl: env_1.ENV.WHATSAPP_WEBHOOK_URL,
    authToken: env_1.ENV.WHATSAPP_WEBHOOK_TOKEN,
});
async function notifyUser(input) {
    const notif = await repository_1.repo.createNotification({
        user_id: input.userId,
        title: input.title,
        body: input.body,
        notification_type: input.notificationType,
        reference_type: input.referenceType ?? null,
        reference_id: input.referenceId ?? null,
    });
    wsServer_1.wsHub.emitToUsers([input.userId], 'notification:new', { notification: notif });
    const user = await repository_1.repo.findUserById(input.userId);
    if (user?.fcm_token) {
        await exports.fcmService.sendPush({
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
//# sourceMappingURL=notifyHelper.js.map