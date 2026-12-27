import crypto from 'crypto';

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

export function isConfiguredRazorpay(keyId?: string, keySecret?: string): boolean {
  if (!keyId || !keySecret) return false;
  const id = keyId.trim().toLowerCase();
  const sec = keySecret.trim().toLowerCase();
  if (!id || !sec) return false;
  const isPlaceholder = (v: string) =>
    v.includes('your_') ||
    v.includes('placeholder') ||
    v.includes('changeme') ||
    v.includes('replace_') ||
    v === 'rzp_test_xxxxxxxx';
  return !isPlaceholder(id) && !isPlaceholder(sec) && id.startsWith('rzp_');
}

export function calculateCommissionBreakdown(
  baseFareInr: number,
  rule: CommissionRule
): FareBreakdown {
  const safeBase = Math.max(0, Number(baseFareInr.toFixed(2)));
  const platformCommissionInr = Number(
    ((safeBase * rule.commissionPercent) / 100).toFixed(2)
  );
  const serviceChargeInr = Number(rule.serviceChargeFixedInr.toFixed(2));
  const gstInr = Number(
    (((platformCommissionInr + serviceChargeInr) * rule.gstPercentOnCommission) / 100).toFixed(2)
  );
  // Customer pays base fare + service charge + GST on platform fee (transparently itemized)
  // Driver receives base fare minus platform commission
  const totalPayableInr = Number((safeBase + serviceChargeInr + gstInr).toFixed(2));
  const driverPayoutInr = Number(Math.max(0, safeBase - platformCommissionInr).toFixed(2));

  return {
    baseFareInr: safeBase,
    platformCommissionInr,
    serviceChargeInr,
    gstInr,
    totalPayableInr,
    driverPayoutInr,
    commissionRuleApplied: rule,
  };
}

export class RazorpayPaymentService {
  private readonly keyId: string | undefined;
  private readonly keySecret: string | undefined;
  private readonly webhookSecret: string | undefined;
  private readonly nodeEnv: string;

  constructor(options?: {
    keyId?: string;
    keySecret?: string;
    webhookSecret?: string;
    nodeEnv?: string;
  }) {
    this.keyId = options?.keyId ?? process.env.RAZORPAY_KEY_ID;
    this.keySecret = options?.keySecret ?? process.env.RAZORPAY_KEY_SECRET;
    this.webhookSecret = options?.webhookSecret ?? process.env.RAZORPAY_WEBHOOK_SECRET;
    this.nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  }

  get isLiveConfigured(): boolean {
    return isConfiguredRazorpay(this.keyId, this.keySecret);
  }

  private assertNotProductionWithoutKeys(action: string): void {
    if (this.nodeEnv === 'production' && !this.isLiveConfigured) {
      throw new Error(
        `Razorpay credentials are missing in production; cannot simulate ${action} when NODE_ENV=production.`
      );
    }
  }

  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    const amountPaise = Math.round(input.amountInr * 100);
    if (amountPaise < 100) {
      throw new Error('Minimum Razorpay order amount is ₹1.00 (100 paise)');
    }

    if (this.isLiveConfigured && this.keyId && this.keySecret) {
      const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: input.receipt.slice(0, 40),
          notes: input.notes ?? {},
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Razorpay create order failed (${response.status}): ${errText}`);
      }

      const data = (await response.json()) as { id: string; amount: number; receipt: string };
      return {
        razorpayOrderId: data.id,
        amountPaise: data.amount,
        amountInr: Number((data.amount / 100).toFixed(2)),
        currency: 'INR',
        receipt: data.receipt,
        keyId: this.keyId,
        source: 'razorpay_api',
        isFallback: false,
      };
    }

    this.assertNotProductionWithoutKeys('createOrder');
    const devOrderId = `order_dev_${crypto.randomBytes(7).toString('hex')}`;
    return {
      razorpayOrderId: devOrderId,
      amountPaise,
      amountInr: Number((amountPaise / 100).toFixed(2)),
      currency: 'INR',
      receipt: input.receipt,
      keyId: this.keyId || 'rzp_test_dev_fallback',
      source: 'dev-fallback',
      isFallback: true,
    };
  }

  /**
   * Computes HMAC-SHA256 signature for Razorpay checkout verification.
   */
  computeCheckoutSignature(orderId: string, paymentId: string): string {
    const secret = this.getVerificationSecret();
    return crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
  }

  private getVerificationSecret(): string {
    if (this.isLiveConfigured && this.keySecret) {
      return this.keySecret;
    }
    this.assertNotProductionWithoutKeys('signatureVerification');
    return this.keySecret && this.keySecret.trim()
      ? this.keySecret
      : 'dev_razorpay_test_secret_only';
  }

  verifyPaymentSignature(
    razorpayOrderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string
  ): boolean {
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return false;
    }
    const expected = this.computeCheckoutSignature(razorpayOrderId, razorpayPaymentId);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(razorpaySignature, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  verifyWebhookSignature(rawBody: string | Buffer, signatureHeader: string | undefined): boolean {
    if (!signatureHeader) return false;
    const secret =
      this.webhookSecret && !this.webhookSecret.toLowerCase().includes('placeholder')
        ? this.webhookSecret
        : this.nodeEnv === 'production'
          ? ''
          : 'dev_razorpay_webhook_secret_only';

    if (!secret) {
      throw new Error('RAZORPAY_WEBHOOK_SECRET is required in production');
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  async initiateRefund(input: RefundInput): Promise<RefundResult> {
    const amountPaise = Math.round(input.amountInr * 100);
    if (amountPaise <= 0) {
      throw new Error('Refund amount must be positive');
    }

    if (
      this.isLiveConfigured &&
      this.keyId &&
      this.keySecret &&
      !input.razorpayPaymentId.startsWith('pay_dev_')
    ) {
      const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
      const response = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(
          input.razorpayPaymentId
        )}/refund`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountPaise,
            notes: input.reason ? { reason: input.reason } : undefined,
          }),
        }
      );

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Razorpay refund failed (${response.status}): ${errText}`);
      }

      const data = (await response.json()) as { id: string; status?: string };
      return {
        refundId: data.id,
        razorpayPaymentId: input.razorpayPaymentId,
        amountInr: Number((amountPaise / 100).toFixed(2)),
        status: data.status === 'processed' ? 'processed' : 'pending',
        source: 'razorpay_api',
        isFallback: false,
      };
    }

    this.assertNotProductionWithoutKeys('initiateRefund');
    return {
      refundId: `rfnd_dev_${crypto.randomBytes(6).toString('hex')}`,
      razorpayPaymentId: input.razorpayPaymentId,
      amountInr: Number((amountPaise / 100).toFixed(2)),
      status: 'processed',
      source: 'dev-fallback',
      isFallback: true,
    };
  }
}
