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
export declare class DevOtpProvider implements OtpProvider {
    name: string;
    sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult>;
}
export declare class Msg91SmsOtpProvider implements OtpProvider {
    private readonly authKey;
    private readonly templateId;
    private readonly senderId?;
    name: string;
    constructor(authKey: string, templateId: string, senderId?: string | undefined);
    sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult>;
}
export declare class TwoFactorSmsOtpProvider implements OtpProvider {
    private readonly apiKey;
    name: string;
    constructor(apiKey: string);
    sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult>;
}
export declare class WebhookSmsOtpProvider implements OtpProvider {
    private readonly gatewayUrl;
    private readonly apiKey;
    name: string;
    constructor(gatewayUrl: string, apiKey: string);
    sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult>;
}
export declare class FcmPushService {
    private readonly fcmServerKey?;
    constructor(fcmServerKey?: string | {
        serverKey?: string;
        nodeEnv?: string;
    } | undefined);
    get isConfigured(): boolean;
    sendPushNotification(payload: PushNotificationPayload): Promise<{
        delivered: boolean;
        provider: string;
        error?: string;
    }>;
    sendPush(payload: PushNotificationPayload): Promise<{
        delivered: boolean;
        provider: string;
        error?: string;
    }>;
}
export declare class WhatsAppWebhookAdapter {
    private readonly options?;
    private readonly token?;
    constructor(options?: string | {
        webhookUrl?: string;
        authToken?: string;
    } | undefined, token?: string | undefined);
    sendTemplateMessage(phone: string, templateName: string, parameters: string[]): Promise<{
        delivered: boolean;
        error?: string;
    }>;
}
