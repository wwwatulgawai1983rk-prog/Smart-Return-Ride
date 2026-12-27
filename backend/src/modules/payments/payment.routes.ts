import { Router } from 'express';
import { z } from 'zod';
import { ENV } from '../../config/env';
import { AppError, sendSuccess } from '../../common/http';
import { repo } from '../../db/repository';
import { authenticate, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { wsHub } from '../../ws/wsServer';
import { notifyUser } from '../notifications/notifyHelper';
import { RazorpayPaymentService } from '../../../../payment_integration/index';

export const paymentRouter = Router();

export const razorpayService = new RazorpayPaymentService({
  keyId: ENV.RAZORPAY_KEY_ID,
  keySecret: ENV.RAZORPAY_KEY_SECRET,
  webhookSecret: ENV.RAZORPAY_WEBHOOK_SECRET,
  nodeEnv: ENV.NODE_ENV,
});

const createOrderSchema = z.object({
  booking_id: z.string().uuid(),
});

paymentRouter.post(
  '/orders',
  authenticate,
  requireRole('customer'),
  validateBody(createOrderSchema),
  async (req, res, next) => {
    try {
      const { booking_id } = req.body as z.infer<typeof createOrderSchema>;
      const booking = await repo.findBookingById(booking_id);
      if (!booking || booking.customer_id !== req.user!.id) {
        throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (!['pending', 'accepted'].includes(booking.status)) {
        throw new AppError(400, 'INVALID_BOOKING_STATUS', 'Booking is not payable in its current status');
      }

      const order = await razorpayService.createOrder({
        amountInr: booking.total_payable_inr,
        receipt: booking.booking_code,
        notes: {
          booking_id: booking.id,
          booking_type: booking.booking_type,
        },
      });

      const payment = await repo.createPayment({
        booking_id: booking.id,
        customer_id: req.user!.id,
        razorpay_order_id: order.razorpayOrderId,
        amount_inr: order.amountInr,
        platform_commission_inr: booking.platform_commission_inr,
        driver_payout_inr: booking.driver_payout_inr,
        currency: 'INR',
        status: 'created',
      });

      sendSuccess(
        res,
        {
          payment_id: payment.id,
          razorpay_order_id: order.razorpayOrderId,
          amount_inr: order.amountInr,
          amount_paise: order.amountPaise,
          currency: 'INR',
          key_id: order.keyId,
          booking_code: booking.booking_code,
          source: order.source,
          is_fallback: order.isFallback,
        },
        'Payment order created',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

const verifySchema = z.object({
  booking_id: z.string().uuid(),
  razorpay_order_id: z.string().min(4),
  razorpay_payment_id: z.string().min(4),
  razorpay_signature: z.string().min(8),
  payment_method: z.string().optional(),
});

paymentRouter.post(
  '/verify',
  authenticate,
  requireRole('customer'),
  validateBody(verifySchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof verifySchema>;
      const booking = await repo.findBookingById(body.booking_id);
      if (!booking || booking.customer_id !== req.user!.id) {
        throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }

      const payment = await repo.findPaymentByOrderId(body.razorpay_order_id);
      if (!payment || payment.booking_id !== booking.id) {
        throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment order not found');
      }

      const valid = razorpayService.verifyPaymentSignature(
        body.razorpay_order_id,
        body.razorpay_payment_id,
        body.razorpay_signature
      );
      if (!valid) {
        await repo.updatePayment(payment.id, { status: 'failed' });
        throw new AppError(400, 'INVALID_SIGNATURE', 'Payment signature verification failed');
      }

      const updatedPayment = await repo.updatePayment(payment.id, {
        razorpay_payment_id: body.razorpay_payment_id,
        razorpay_signature: body.razorpay_signature,
        payment_method: body.payment_method ?? 'upi',
        status: 'paid',
        paid_at: new Date().toISOString(),
      });

      const updatedBooking = await repo.updateBooking(booking.id, { status: 'confirmed' });

      const driverProfile = await repo.getDriverProfile(booking.driver_id);
      if (driverProfile) {
        await repo.updateDriverProfile(booking.driver_id, {
          total_earnings_inr: Number(
            (Number(driverProfile.total_earnings_inr) + Number(booking.driver_payout_inr)).toFixed(2)
          ),
        });
      }

      wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'booking:status_changed', {
        booking_id: booking.id,
        booking_code: booking.booking_code,
        status: 'confirmed',
      });

      await notifyUser({
        userId: booking.driver_id,
        title: 'Payment Confirmed',
        body: `Payment received for booking ${booking.booking_code}. Booking is now confirmed.`,
        notificationType: 'payment_confirmed',
        referenceType: 'booking',
        referenceId: booking.id,
      });

      sendSuccess(res, { payment: updatedPayment, booking: updatedBooking }, 'Payment verified');
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post('/webhook', async (req, res, next) => {
  try {
    const signature = String(req.headers['x-razorpay-signature'] ?? '');
    const rawBody = JSON.stringify(req.body ?? {});
    const valid = razorpayService.verifyWebhookSignature(rawBody, signature);
    if (!valid && ENV.NODE_ENV === 'production') {
      throw new AppError(400, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay webhook signature');
    }

    const event = req.body?.event;
    if (event === 'payment.captured') {
      const entity = req.body?.payload?.payment?.entity;
      if (entity?.order_id) {
        const payment = await repo.findPaymentByOrderId(String(entity.order_id));
        if (payment && payment.status !== 'paid') {
          await repo.updatePayment(payment.id, {
            razorpay_payment_id: String(entity.id ?? ''),
            payment_method: String(entity.method ?? 'online'),
            status: 'paid',
            paid_at: new Date().toISOString(),
            webhook_payload: req.body,
          });
          await repo.updateBooking(payment.booking_id, { status: 'confirmed' });
        }
      }
    }

    sendSuccess(res, { received: true });
  } catch (err) {
    next(err);
  }
});

paymentRouter.get('/history', authenticate, async (req, res, next) => {
  try {
    const payments = await repo.listPayments(req.user!.role === 'admin' ? undefined : req.user!.id);
    sendSuccess(res, payments);
  } catch (err) {
    next(err);
  }
});

paymentRouter.post('/:paymentId/refund', authenticate, async (req, res, next) => {
  try {
    const payment = await repo.findPaymentById(String(req.params.paymentId));
    if (!payment) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
    if (req.user!.role !== 'admin' && payment.customer_id !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Not authorized to refund this payment');
    }
    if (payment.status !== 'paid' || !payment.razorpay_payment_id) {
      throw new AppError(400, 'NOT_REFUNDABLE', 'Only paid transactions can be refunded');
    }

    const amountInr = req.body?.amount_inr ? Number(req.body.amount_inr) : payment.amount_inr;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Booking cancellation';

    const refund = await razorpayService.initiateRefund({
      razorpayPaymentId: payment.razorpay_payment_id,
      amountInr,
      reason,
    });

    const updated = await repo.updatePayment(payment.id, {
      status: 'refunded',
      refund_id: refund.refundId,
      refund_amount_inr: refund.amountInr,
      refund_status: refund.status,
      refunded_at: new Date().toISOString(),
    });

    sendSuccess(res, {
      payment: updated,
      refund_id: refund.refundId,
      refund_amount_inr: refund.amountInr,
    });
  } catch (err) {
    next(err);
  }
});
