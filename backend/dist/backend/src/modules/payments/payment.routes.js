"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.razorpayService = exports.paymentRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const env_1 = require("../../config/env");
const http_1 = require("../../common/http");
const repository_1 = require("../../db/repository");
const auth_1 = require("../../middleware/auth");
const validate_1 = require("../../middleware/validate");
const wsServer_1 = require("../../ws/wsServer");
const notifyHelper_1 = require("../notifications/notifyHelper");
const index_1 = require("../../../../payment_integration/index");
exports.paymentRouter = (0, express_1.Router)();
exports.razorpayService = new index_1.RazorpayPaymentService({
    keyId: env_1.ENV.RAZORPAY_KEY_ID,
    keySecret: env_1.ENV.RAZORPAY_KEY_SECRET,
    webhookSecret: env_1.ENV.RAZORPAY_WEBHOOK_SECRET,
    nodeEnv: env_1.ENV.NODE_ENV,
});
const createOrderSchema = zod_1.z.object({
    booking_id: zod_1.z.string().uuid(),
});
exports.paymentRouter.post('/orders', auth_1.authenticate, (0, auth_1.requireRole)('customer'), (0, validate_1.validateBody)(createOrderSchema), async (req, res, next) => {
    try {
        const { booking_id } = req.body;
        const booking = await repository_1.repo.findBookingById(booking_id);
        if (!booking || booking.customer_id !== req.user.id) {
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        }
        if (!['pending', 'accepted'].includes(booking.status)) {
            throw new http_1.AppError(400, 'INVALID_BOOKING_STATUS', 'Booking is not payable in its current status');
        }
        const order = await exports.razorpayService.createOrder({
            amountInr: booking.total_payable_inr,
            receipt: booking.booking_code,
            notes: {
                booking_id: booking.id,
                booking_type: booking.booking_type,
            },
        });
        const payment = await repository_1.repo.createPayment({
            booking_id: booking.id,
            customer_id: req.user.id,
            razorpay_order_id: order.razorpayOrderId,
            amount_inr: order.amountInr,
            platform_commission_inr: booking.platform_commission_inr,
            driver_payout_inr: booking.driver_payout_inr,
            currency: 'INR',
            status: 'created',
        });
        (0, http_1.sendSuccess)(res, {
            payment_id: payment.id,
            razorpay_order_id: order.razorpayOrderId,
            amount_inr: order.amountInr,
            amount_paise: order.amountPaise,
            currency: 'INR',
            key_id: order.keyId,
            booking_code: booking.booking_code,
            source: order.source,
            is_fallback: order.isFallback,
        }, 'Payment order created', 201);
    }
    catch (err) {
        next(err);
    }
});
const verifySchema = zod_1.z.object({
    booking_id: zod_1.z.string().uuid(),
    razorpay_order_id: zod_1.z.string().min(4),
    razorpay_payment_id: zod_1.z.string().min(4),
    razorpay_signature: zod_1.z.string().min(8),
    payment_method: zod_1.z.string().optional(),
});
exports.paymentRouter.post('/verify', auth_1.authenticate, (0, auth_1.requireRole)('customer'), (0, validate_1.validateBody)(verifySchema), async (req, res, next) => {
    try {
        const body = req.body;
        const booking = await repository_1.repo.findBookingById(body.booking_id);
        if (!booking || booking.customer_id !== req.user.id) {
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        }
        const payment = await repository_1.repo.findPaymentByOrderId(body.razorpay_order_id);
        if (!payment || payment.booking_id !== booking.id) {
            throw new http_1.AppError(404, 'PAYMENT_NOT_FOUND', 'Payment order not found');
        }
        const valid = exports.razorpayService.verifyPaymentSignature(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature);
        if (!valid) {
            await repository_1.repo.updatePayment(payment.id, { status: 'failed' });
            throw new http_1.AppError(400, 'INVALID_SIGNATURE', 'Payment signature verification failed');
        }
        const updatedPayment = await repository_1.repo.updatePayment(payment.id, {
            razorpay_payment_id: body.razorpay_payment_id,
            razorpay_signature: body.razorpay_signature,
            payment_method: body.payment_method ?? 'upi',
            status: 'paid',
            paid_at: new Date().toISOString(),
        });
        const updatedBooking = await repository_1.repo.updateBooking(booking.id, { status: 'confirmed' });
        const driverProfile = await repository_1.repo.getDriverProfile(booking.driver_id);
        if (driverProfile) {
            await repository_1.repo.updateDriverProfile(booking.driver_id, {
                total_earnings_inr: Number((Number(driverProfile.total_earnings_inr) + Number(booking.driver_payout_inr)).toFixed(2)),
            });
        }
        wsServer_1.wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'booking:status_changed', {
            booking_id: booking.id,
            booking_code: booking.booking_code,
            status: 'confirmed',
        });
        await (0, notifyHelper_1.notifyUser)({
            userId: booking.driver_id,
            title: 'Payment Confirmed',
            body: `Payment received for booking ${booking.booking_code}. Booking is now confirmed.`,
            notificationType: 'payment_confirmed',
            referenceType: 'booking',
            referenceId: booking.id,
        });
        (0, http_1.sendSuccess)(res, { payment: updatedPayment, booking: updatedBooking }, 'Payment verified');
    }
    catch (err) {
        next(err);
    }
});
exports.paymentRouter.post('/webhook', async (req, res, next) => {
    try {
        const signature = String(req.headers['x-razorpay-signature'] ?? '');
        const rawBody = JSON.stringify(req.body ?? {});
        const valid = exports.razorpayService.verifyWebhookSignature(rawBody, signature);
        if (!valid && env_1.ENV.NODE_ENV === 'production') {
            throw new http_1.AppError(400, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay webhook signature');
        }
        const event = req.body?.event;
        if (event === 'payment.captured') {
            const entity = req.body?.payload?.payment?.entity;
            if (entity?.order_id) {
                const payment = await repository_1.repo.findPaymentByOrderId(String(entity.order_id));
                if (payment && payment.status !== 'paid') {
                    await repository_1.repo.updatePayment(payment.id, {
                        razorpay_payment_id: String(entity.id ?? ''),
                        payment_method: String(entity.method ?? 'online'),
                        status: 'paid',
                        paid_at: new Date().toISOString(),
                        webhook_payload: req.body,
                    });
                    await repository_1.repo.updateBooking(payment.booking_id, { status: 'confirmed' });
                }
            }
        }
        (0, http_1.sendSuccess)(res, { received: true });
    }
    catch (err) {
        next(err);
    }
});
exports.paymentRouter.get('/history', auth_1.authenticate, async (req, res, next) => {
    try {
        const payments = await repository_1.repo.listPayments(req.user.role === 'admin' ? undefined : req.user.id);
        (0, http_1.sendSuccess)(res, payments);
    }
    catch (err) {
        next(err);
    }
});
exports.paymentRouter.post('/:paymentId/refund', auth_1.authenticate, async (req, res, next) => {
    try {
        const payment = await repository_1.repo.findPaymentById(String(req.params.paymentId));
        if (!payment)
            throw new http_1.AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
        if (req.user.role !== 'admin' && payment.customer_id !== req.user.id) {
            throw new http_1.AppError(403, 'FORBIDDEN', 'Not authorized to refund this payment');
        }
        if (payment.status !== 'paid' || !payment.razorpay_payment_id) {
            throw new http_1.AppError(400, 'NOT_REFUNDABLE', 'Only paid transactions can be refunded');
        }
        const amountInr = req.body?.amount_inr ? Number(req.body.amount_inr) : payment.amount_inr;
        const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Booking cancellation';
        const refund = await exports.razorpayService.initiateRefund({
            razorpayPaymentId: payment.razorpay_payment_id,
            amountInr,
            reason,
        });
        const updated = await repository_1.repo.updatePayment(payment.id, {
            status: 'refunded',
            refund_id: refund.refundId,
            refund_amount_inr: refund.amountInr,
            refund_status: refund.status,
            refunded_at: new Date().toISOString(),
        });
        (0, http_1.sendSuccess)(res, {
            payment: updated,
            refund_id: refund.refundId,
            refund_amount_inr: refund.amountInr,
        });
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=payment.routes.js.map