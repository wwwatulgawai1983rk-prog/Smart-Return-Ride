"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.whatsappService = exports.fcmService = exports.otpProvider = void 0;
exports.createOtpProvider = createOtpProvider;
exports.getOtpProviderStatus = getOtpProviderStatus;
exports.notifyUser = notifyUser;
const env_1 = require("../../config/env");
const repository_1 = require("../../db/repository");
const wsServer_1 = require("../../ws/wsServer");
const index_1 = require("../../../../notification_service/index");
function isPlaceholder(value) {
    const normalized = value.trim().toLowerCase();
    return (!normalized ||
        normalized.includes('placeholder') ||
        normalized.includes('your_') ||
        normalized.includes('changeme') ||
        normalized.includes('dev_sms_key'));
}
function resolveOtpProviderConfig() {
    const mode = env_1.ENV.NODE_ENV;
    const selected = (env_1.ENV.SMS_OTP_PROVIDER || 'auto').toLowerCase();
    const smsUrl = env_1.ENV.SMS_OTP_WEBHOOK_URL.trim();
    const smsKey = env_1.ENV.SMS_OTP_API_KEY.trim();
    const webhookReady = Boolean(smsUrl && smsKey && !isPlaceholder(smsUrl) && !isPlaceholder(smsKey));
    const msg91Key = env_1.ENV.MSG91_AUTH_KEY.trim();
    const msg91Template = env_1.ENV.MSG91_TEMPLATE_ID.trim();
    const msg91Ready = Boolean(msg91Key && msg91Template && !isPlaceholder(msg91Key) && !isPlaceholder(msg91Template));
    const twoFactorKey = env_1.ENV.TWOFACTOR_API_KEY.trim();
    const twoFactorReady = Boolean(twoFactorKey && !isPlaceholder(twoFactorKey));
    if ((selected === 'msg91' || selected === 'auto') && msg91Ready) {
        const provider = new index_1.Msg91SmsOtpProvider(msg91Key, msg91Template, env_1.ENV.MSG91_SENDER_ID || undefined);
        return {
            provider,
            status: { configured: true, provider: provider.name, mode },
        };
    }
    if ((selected === 'twofactor' || selected === '2factor' || selected === 'auto') && twoFactorReady) {
        const provider = new index_1.TwoFactorSmsOtpProvider(twoFactorKey);
        return {
            provider,
            status: { configured: true, provider: provider.name, mode },
        };
    }
    if ((selected === 'webhook' || selected === 'auto') && webhookReady) {
        const provider = new index_1.WebhookSmsOtpProvider(smsUrl, smsKey);
        return {
            provider,
            status: { configured: true, provider: provider.name, mode },
        };
    }
    if (mode === 'production') {
        const reason = selected === 'msg91'
            ? 'MSG91_AUTH_KEY and MSG91_TEMPLATE_ID must be configured in production'
            : selected === 'twofactor' || selected === '2factor'
                ? 'TWOFACTOR_API_KEY must be configured in production'
                : 'SMS_OTP_WEBHOOK_URL and SMS_OTP_API_KEY (or MSG91/2Factor credentials) must be configured in production';
        return {
            provider: new index_1.UnconfiguredOtpProvider(reason),
            status: {
                configured: false,
                provider: 'unconfigured-sms-provider',
                mode,
                issue: 'SMS_PROVIDER_NOT_CONFIGURED',
            },
        };
    }
    const devProvider = new index_1.DevOtpProvider();
    return {
        provider: devProvider,
        status: { configured: true, provider: devProvider.name, mode },
    };
}
const resolvedOtp = resolveOtpProviderConfig();
function createOtpProvider() {
    return resolvedOtp.provider;
}
function getOtpProviderStatus() {
    return resolvedOtp.status;
}
exports.otpProvider = resolvedOtp.provider;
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