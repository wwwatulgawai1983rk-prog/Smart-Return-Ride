"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WhatsAppWebhookAdapter = exports.FcmPushService = exports.WebhookSmsOtpProvider = exports.TwoFactorSmsOtpProvider = exports.Msg91SmsOtpProvider = exports.DevOtpProvider = void 0;
class DevOtpProvider {
    name = 'dev-console-otp-provider';
    async sendOtp(payload) {
        console.info(`[OTP][dev-fallback] phone=${payload.phone} purpose=${payload.purpose} expires=${payload.expiresInMinutes}m code=${payload.otpCode}`);
        return {
            delivered: true,
            provider: this.name,
            messageId: `dev_otp_${Date.now()}`,
        };
    }
}
exports.DevOtpProvider = DevOtpProvider;
class Msg91SmsOtpProvider {
    authKey;
    templateId;
    senderId;
    name = 'msg91-sms-provider';
    constructor(authKey, templateId, senderId) {
        this.authKey = authKey;
        this.templateId = templateId;
        this.senderId = senderId;
    }
    async sendOtp(payload) {
        try {
            const cleanPhone = payload.phone.replace(/[^0-9]/g, '');
            const url = `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(this.templateId)}&mobile=${encodeURIComponent(cleanPhone)}&otp=${encodeURIComponent(payload.otpCode)}`;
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
        }
        catch (e) {
            return {
                delivered: false,
                provider: this.name,
                error: e.message,
            };
        }
    }
}
exports.Msg91SmsOtpProvider = Msg91SmsOtpProvider;
class TwoFactorSmsOtpProvider {
    apiKey;
    name = '2factor-sms-provider';
    constructor(apiKey) {
        this.apiKey = apiKey;
    }
    async sendOtp(payload) {
        try {
            const cleanPhone = payload.phone.replace(/[^0-9]/g, '');
            const url = `https://2factor.in/API/V1/${encodeURIComponent(this.apiKey)}/SMS/${encodeURIComponent(cleanPhone)}/${encodeURIComponent(payload.otpCode)}/AUTOGEN`;
            const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
            return {
                delivered: response.ok,
                provider: this.name,
            };
        }
        catch (e) {
            return {
                delivered: false,
                provider: this.name,
                error: e.message,
            };
        }
    }
}
exports.TwoFactorSmsOtpProvider = TwoFactorSmsOtpProvider;
class WebhookSmsOtpProvider {
    gatewayUrl;
    apiKey;
    name = 'webhook-sms-provider';
    constructor(gatewayUrl, apiKey) {
        this.gatewayUrl = gatewayUrl;
        this.apiKey = apiKey;
    }
    async sendOtp(payload) {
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
        }
        catch (e) {
            console.warn(`[SMS Gateway Warning] Cannot reach SMS webhook. OTP generated on server: ${payload.otpCode}`);
            return {
                delivered: false,
                provider: this.name,
            };
        }
    }
}
exports.WebhookSmsOtpProvider = WebhookSmsOtpProvider;
class FcmPushService {
    fcmServerKey;
    constructor(fcmServerKey) {
        this.fcmServerKey = fcmServerKey;
    }
    get isConfigured() {
        const key = typeof this.fcmServerKey === 'string' ? this.fcmServerKey : this.fcmServerKey?.serverKey;
        return Boolean(key &&
            !key.includes('placeholder') &&
            !key.includes('your_'));
    }
    async sendPushNotification(payload) {
        const key = typeof this.fcmServerKey === 'string' ? this.fcmServerKey : this.fcmServerKey?.serverKey;
        if (!this.isConfigured || !payload.fcmToken) {
            console.info(`[FCM Push][simulated] userId=${payload.userId} title="${payload.title}" body="${payload.body}"`);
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
        }
        catch (err) {
            return {
                delivered: false,
                provider: 'fcm',
                error: err.message,
            };
        }
    }
    async sendPush(payload) {
        return this.sendPushNotification(payload);
    }
}
exports.FcmPushService = FcmPushService;
class WhatsAppWebhookAdapter {
    options;
    token;
    constructor(options, token) {
        this.options = options;
        this.token = token;
    }
    async sendTemplateMessage(phone, templateName, parameters) {
        const url = typeof this.options === 'string' ? this.options : this.options?.webhookUrl;
        const authTok = typeof this.options === 'string' ? this.token : this.options?.authToken;
        if (!url) {
            console.info(`[WhatsApp][simulated] phone=${phone} template=${templateName} params=${parameters.join(',')}`);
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
        }
        catch (e) {
            return { delivered: false, error: e.message };
        }
    }
}
exports.WhatsAppWebhookAdapter = WhatsAppWebhookAdapter;
//# sourceMappingURL=index.js.map