import { FcmPushService, OtpProvider, WhatsAppWebhookAdapter } from '../../../../notification_service/index';
export declare function createOtpProvider(): OtpProvider;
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
