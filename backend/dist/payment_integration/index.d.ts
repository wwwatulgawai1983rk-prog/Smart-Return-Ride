export type ServiceMode = 'passenger' | 'goods';
export interface CommissionRule {
    mode: ServiceMode;
    commissionPercent: number;
    serviceChargeFixedInr: number;
    gstPercentOnCommission: number;
}
export interface FareBreakdown {
    baseFareInr: number;
    platformCommissionInr: number;
    serviceChargeInr: number;
    gstInr: number;
    totalPayableInr: number;
    driverPayoutInr: number;
    commissionRuleApplied: CommissionRule;
}
export interface CreateOrderInput {
    amountInr: number;
    receipt: string;
    notes?: Record<string, string>;
}
export interface CreateOrderResult {
    razorpayOrderId: string;
    amountPaise: number;
    amountInr: number;
    currency: 'INR';
    receipt: string;
    keyId: string;
    source: 'razorpay_api' | 'dev-fallback';
    isFallback: boolean;
}
export interface RefundInput {
    razorpayPaymentId: string;
    amountInr: number;
    reason?: string;
}
export interface RefundResult {
    refundId: string;
    razorpayPaymentId: string;
    amountInr: number;
    status: 'processed' | 'pending';
    source: 'razorpay_api' | 'dev-fallback';
    isFallback: boolean;
}
export declare function isConfiguredRazorpay(keyId?: string, keySecret?: string): boolean;
export declare function calculateCommissionBreakdown(baseFareInr: number, rule: CommissionRule): FareBreakdown;
export declare class RazorpayPaymentService {
    private readonly keyId;
    private readonly keySecret;
    private readonly webhookSecret;
    private readonly nodeEnv;
    constructor(options?: {
        keyId?: string;
        keySecret?: string;
        webhookSecret?: string;
        nodeEnv?: string;
    });
    get isLiveConfigured(): boolean;
    private assertNotProductionWithoutKeys;
    createOrder(input: CreateOrderInput): Promise<CreateOrderResult>;
    /**
     * Computes HMAC-SHA256 signature for Razorpay checkout verification.
     */
    computeCheckoutSignature(orderId: string, paymentId: string): string;
    private getVerificationSecret;
    verifyPaymentSignature(razorpayOrderId: string, razorpayPaymentId: string, razorpaySignature: string): boolean;
    verifyWebhookSignature(rawBody: string | Buffer, signatureHeader: string | undefined): boolean;
    initiateRefund(input: RefundInput): Promise<RefundResult>;
}
