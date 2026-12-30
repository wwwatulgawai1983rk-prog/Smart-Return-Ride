import { FcmPushService, OtpProvider, WhatsAppWebhookAdapter } from '../../../../notification_service/index';
export interface OtpProviderStatus {
    configured: boolean;
    provider: string;
    mode: 'production' | 'development' | 'test';
    issue?: string;
}
export declare function createOtpProvider(): OtpProvider;
export declare function getOtpProviderStatus(): OtpProviderStatus;
export declare const otpProvider: OtpProvider;
export declare const fcmService: FcmPushService;
export declare const whatsappService: WhatsAppWebhookAdapter;
export declare function notifyUser(input: {
    userId: string;
    title: string;
    body: string;
    notificationType: string;
    referenceType?: string;
    referenceId?: string;
}): Promise<void>;
