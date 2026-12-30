"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WhatsAppWebhookAdapter = exports.FcmPushService = exports.WebhookSmsOtpProvider = exports.TwoFactorSmsOtpProvider = exports.Msg91SmsOtpProvider = exports.UnconfiguredOtpProvider = exports.DevOtpProvider = void 0;
const DEFAULT_SMS_TIMEOUT_MS = 10_000;
function maskPhone(phone) {
    const clean = phone.trim();
    if (clean.length <= 4)
        return '****';
    return `${'*'.repeat(Math.max(0, clean.length - 4))}${clean.slice(-4)}`;
}
class DevOtpProvider {
    name = 'dev-console-otp-provider';
    async sendOtp(payload) {
        if (process.env.NODE_ENV === 'production') {
            return {
                delivered: false,
                provider: this.name,
                error: 'DEV_OTP_DISABLED_IN_PRODUCTION',
            };
        }
        console.info(`[OTP][dev-fallback] phone=${maskPhone(payload.phone)} purpose=${payload.purpose} expires=${payload.expiresInMinutes}m (OTP code redacted from logs)`);
        return {
            delivered: true,
            provider: this.name,
            messageId: `dev_otp_${Date.now()}`,
        };
    }
}
exports.DevOtpProvider = DevOtpProvider;
class UnconfiguredOtpProvider {
    reason;
    name = 'unconfigured-sms-provider';
    constructor(reason = 'SMS OTP provider is not configured') {
        this.reason = reason;
    }
    async sendOtp(_payload) {
        console.error(`[SMS OTP Error] ${this.reason}`);
        return {
            delivered: false,
            provider: this.name,
            error: 'SMS_PROVIDER_NOT_CONFIGURED',
        };
    }
}
exports.UnconfiguredOtpProvider = UnconfiguredOtpProvider;
class Msg91SmsOtpProvider {
    authKey;
    templateId;
    senderId;
    timeoutMs;
    name = 'msg91-sms-provider';
    constructor(authKey, templateId, senderId, timeoutMs = DEFAULT_SMS_TIMEOUT_MS) {
        this.authKey = authKey;
        this.templateId = templateId;
        this.senderId = senderId;
        this.timeoutMs = timeoutMs;
    }
    async sendOtp(payload) {
        try {
            const cleanPhone = payload.phone.replace(/[^0-9]/g, '');
            const senderParam = this.senderId
                ? `&sender=${encodeURIComponent(this.senderId)}`
                : '';
            const url = `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(this.templateId)}&mobile=${encodeURIComponent(cleanPhone)}&otp=${encodeURIComponent(payload.otpCode)}${senderParam}`;
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    authkey: this.authKey,
                    'Content-Type': 'application/json',
                },
                signal: AbortSignal.timeout(this.timeoutMs),
            });
            if (!response.ok) {
                console.warn(`[SMS OTP Warning] MSG91 returned HTTP ${response.status} for ${maskPhone(payload.phone)}`);
                return {
                    delivered: false,
                    provider: this.name,
                    statusCode: response.status,
                    error: `MSG91_HTTP_${response.status}`,
                };
            }
            // Verify MSG91 JSON semantics when present (type === 'error' indicates rejection)
            let messageId;
            try {
                const body = (await response.json());
                if (body.type === 'error') {
                    console.warn(`[SMS OTP Warning] MSG91 rejected request for ${maskPhone(payload.phone)}`);
                    return {
                        delivered: false,
                        provider: this.name,
                        statusCode: response.status,
                        error: 'MSG91_PROVIDER_REJECTED',
                    };
                }
                messageId = body.request_id ?? body.message;
            }
            catch {
                // Non-JSON 2xx response accepted by HTTP status
            }
            return {
                delivered: true,
                provider: this.name,
                statusCode: response.status,
                messageId,
            };
        }
        catch (e) {
            const err = e;
            const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
            console.warn(`[SMS OTP Warning] MSG91 ${isTimeout ? 'timeout' : 'request error'} for ${maskPhone(payload.phone)}`);
            return {
                delivered: false,
                provider: this.name,
                error: isTimeout ? 'SMS_PROVIDER_TIMEOUT' : 'SMS_PROVIDER_REQUEST_ERROR',
            };
        }
    }
}
exports.Msg91SmsOtpProvider = Msg91SmsOtpProvider;
class TwoFactorSmsOtpProvider {
    apiKey;
    timeoutMs;
    name = '2factor-sms-provider';
    constructor(apiKey, timeoutMs = DEFAULT_SMS_TIMEOUT_MS) {
        this.apiKey = apiKey;
        this.timeoutMs = timeoutMs;
    }
    async sendOtp(payload) {
        try {
            const cleanPhone = payload.phone.replace(/[^0-9]/g, '');
            const url = `https://2factor.in/API/V1/${encodeURIComponent(this.apiKey)}/SMS/${encodeURIComponent(cleanPhone)}/${encodeURIComponent(payload.otpCode)}`;
            const response = await fetch(url, { signal: AbortSignal.timeout(this.timeoutMs) });
            if (!response.ok) {
                console.warn(`[SMS OTP Warning] 2Factor returned HTTP ${response.status} for ${maskPhone(payload.phone)}`);
                return {
                    delivered: false,
                    provider: this.name,
                    statusCode: response.status,
                    error: `TWOFACTOR_HTTP_${response.status}`,
                };
            }
            let messageId;
            try {
                const body = (await response.json());
                if (body.Status && body.Status.toLowerCase() !== 'success') {
                    console.warn(`[SMS OTP Warning] 2Factor rejected request for ${maskPhone(payload.phone)}`);
                    return {
                        delivered: false,
                        provider: this.name,
                        statusCode: response.status,
                        error: 'TWOFACTOR_PROVIDER_REJECTED',
                    };
                }
                messageId = body.Details;
            }
            catch {
                // Non-JSON 2xx response
            }
            return {
                delivered: true,
                provider: this.name,
                statusCode: response.status,
                messageId,
            };
        }
        catch (e) {
            const err = e;
            const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
            console.warn(`[SMS OTP Warning] 2Factor ${isTimeout ? 'timeout' : 'request error'} for ${maskPhone(payload.phone)}`);
            return {
                delivered: false,
                provider: this.name,
                error: isTimeout ? 'SMS_PROVIDER_TIMEOUT' : 'SMS_PROVIDER_REQUEST_ERROR',
            };
        }
    }
}
exports.TwoFactorSmsOtpProvider = TwoFactorSmsOtpProvider;
class WebhookSmsOtpProvider {
    gatewayUrl;
    apiKey;
    timeoutMs;
    name = 'webhook-sms-provider';
    constructor(gatewayUrl, apiKey, timeoutMs = DEFAULT_SMS_TIMEOUT_MS) {
        this.gatewayUrl = gatewayUrl;
        this.apiKey = apiKey;
        this.timeoutMs = timeoutMs;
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
                signal: AbortSignal.timeout(this.timeoutMs),
            });
            if (!response.ok) {
                console.warn(`[SMS OTP Warning] Webhook returned HTTP ${response.status} for ${maskPhone(payload.phone)}`);
                return {
                    delivered: false,
                    provider: this.name,
                    statusCode: response.status,
                    error: `WEBHOOK_HTTP_${response.status}`,
                };
            }
            // Inspect JSON delivery status if the webhook reports an explicit failure
            let messageId;
            try {
                const data = (await response.json());
                if (data.delivered === false ||
                    data.success === false ||
                    (typeof data.status === 'string' &&
                        ['failed', 'error', 'rejected'].includes(data.status.toLowerCase()))) {
                    console.warn(`[SMS OTP Warning] Webhook reported delivery failure for ${maskPhone(payload.phone)}`);
                    return {
                        delivered: false,
                        provider: this.name,
                        statusCode: response.status,
                        error: 'WEBHOOK_DELIVERY_REJECTED',
                    };
                }
                messageId = data.messageId ?? data.id;
            }
            catch {
                // Provider returned empty or plain-text 2xx response
            }
            return {
                delivered: true,
                provider: this.name,
                statusCode: response.status,
                messageId,
            };
        }
        catch (e) {
            const err = e;
            const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
            console.warn(`[SMS OTP Warning] Webhook ${isTimeout ? 'timeout' : 'unreachable'} for ${maskPhone(payload.phone)}`);
            return {
                delivered: false,
                provider: this.name,
                error: isTimeout ? 'SMS_PROVIDER_TIMEOUT' : 'SMS_PROVIDER_UNREACHABLE',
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
        return Boolean(key && !key.includes('placeholder') && !key.includes('your_'));
    }
    async sendPushNotification(payload) {
        const key = typeof this.fcmServerKey === 'string' ? this.fcmServerKey : this.fcmServerKey?.serverKey;
        if (!this.isConfigured || !payload.fcmToken) {
            console.info(`[FCM Push][simulated] userId=${payload.userId} title="${payload.title}"`);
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
        }
        catch (e) {
            return { delivered: false, error: e.message };
        }
    }
}
exports.WhatsAppWebhookAdapter = WhatsAppWebhookAdapter;
//# sourceMappingURL=index.js.map