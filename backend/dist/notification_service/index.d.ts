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
export declare class DevOtpProvider implements OtpProvider {
    readonly name = "dev-console-otp";
    readonly sentLog: Array<OtpDispatchPayload & {
        sentAt: string;
    }>;
    sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult>;
}
export declare class WebhookSmsOtpProvider implements OtpProvider {
    private readonly gatewayUrl;
    private readonly apiKey;
    readonly name = "sms-gateway-webhook";
    constructor(gatewayUrl: string, apiKey: string);
    sendOtp(payload: OtpDispatchPayload): Promise<OtpDispatchResult>;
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
export declare class FcmPushService {
    private readonly serverKey;
    private readonly nodeEnv;
    readonly devLog: Array<PushMessagePayload & {
        sentAt: string;
    }>;
    constructor(options?: {
        serverKey?: string;
        nodeEnv?: string;
    });
    get isConfigured(): boolean;
    sendPush(payload: PushMessagePayload): Promise<PushDeliveryResult>;
}
export interface WhatsAppNotificationPayload {
    phone: string;
    templateName: string;
    variables: Record<string, string>;
}
export declare class WhatsAppWebhookAdapter {
    private readonly webhookUrl;
    private readonly authToken;
    constructor(options?: {
        webhookUrl?: string;
        authToken?: string;
    });
    get isEnabled(): boolean;
    sendTemplate(payload: WhatsAppNotificationPayload): Promise<{
        sent: boolean;
        skipped?: boolean;
    }>;
}
export declare function createOtpProvider(): OtpProvider;
