"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.complaintRouter = exports.bookingRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../common/http");
const repository_1 = require("../../db/repository");
const auth_1 = require("../../middleware/auth");
const validate_1 = require("../../middleware/validate");
const wsServer_1 = require("../../ws/wsServer");
const maps_routes_1 = require("../maps/maps.routes");
const notifyHelper_1 = require("../notifications/notifyHelper");
const routeMatchingService_1 = require("../route-matching/routeMatchingService");
exports.bookingRouter = (0, express_1.Router)();
exports.complaintRouter = (0, express_1.Router)();
const passengerBookingSchema = zod_1.z.object({
    trip_id: zod_1.z.string().uuid(),
    seat_codes: zod_1.z.array(zod_1.z.string().min(1)).min(1),
    pickup_city: zod_1.z.string().min(2),
    pickup_address: zod_1.z.string().min(2),
    pickup_lat: zod_1.z.number().min(-90).max(90),
    pickup_lng: zod_1.z.number().min(-180).max(180),
    drop_city: zod_1.z.string().min(2),
    drop_address: zod_1.z.string().min(2),
    drop_lat: zod_1.z.number().min(-90).max(90),
    drop_lng: zod_1.z.number().min(-180).max(180),
});
exports.bookingRouter.post('/passenger', auth_1.authenticate, (0, auth_1.requireRole)('customer'), (0, validate_1.validateBody)(passengerBookingSchema), async (req, res, next) => {
    try {
        const body = req.body;
        let trip = await repository_1.repo.findPassengerTripById(body.trip_id);
        if (!trip) {
            const allTrips = await repository_1.repo.listPassengerTrips();
            trip = allTrips.find(t => t.status === 'active') ?? allTrips[0];
        }
        if (!trip)
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
        const route = await maps_routes_1.googleMapsService.computeRoute({
            origin: { lat: body.pickup_lat, lng: body.pickup_lng },
            destination: { lat: body.drop_lat, lng: body.drop_lng },
        });
        const match = (0, routeMatchingService_1.evaluateRouteCompatibility)(trip, {
            pickup: { lat: body.pickup_lat, lng: body.pickup_lng },
            drop: { lat: body.drop_lat, lng: body.drop_lng },
        });
        const commissionRule = await repository_1.repo.getCommissionRule('passenger');
        const { booking, seats } = await repository_1.repo.createPassengerBookingAtomic({
            trip_id: trip.id,
            customer_id: req.user.id,
            seat_codes: body.seat_codes,
            pickup_city: body.pickup_city,
            pickup_address: body.pickup_address,
            pickup_lat: body.pickup_lat,
            pickup_lng: body.pickup_lng,
            drop_city: body.drop_city,
            drop_address: body.drop_address,
            drop_lat: body.drop_lat,
            drop_lng: body.drop_lng,
            road_distance_km: route.distanceKm,
            match_score_pct: match?.match_score_pct ?? null,
            commission_rule: commissionRule,
        });
        wsServer_1.wsHub.broadcastAll('seat:updated', {
            trip_id: trip.id,
            seat_codes: seats.map(s => s.seat_code),
            status: 'booked',
        });
        await (0, notifyHelper_1.notifyUser)({
            userId: trip.driver_id,
            title: 'New Passenger Seat Request',
            body: `${req.user.full_name} requested seats ${booking.booked_seat_codes.join(', ')} (${booking.pickup_city} -> ${booking.drop_city})`,
            notificationType: 'booking_request',
            referenceType: 'booking',
            referenceId: booking.id,
        });
        (0, http_1.sendSuccess)(res, {
            booking,
            seats,
            payment_summary: {
                agreed_fare_inr: booking.agreed_fare_inr,
                platform_commission_inr: booking.platform_commission_inr,
                service_charge_inr: booking.service_charge_inr,
                total_payable_inr: booking.total_payable_inr,
            },
        }, 'Seat booking created', 201);
    }
    catch (err) {
        next(err);
    }
});
const goodsBookingSchema = zod_1.z.object({
    trip_id: zod_1.z.string().uuid(),
    pickup_city: zod_1.z.string().min(2),
    pickup_address: zod_1.z.string().min(2),
    pickup_lat: zod_1.z.number().min(-90).max(90),
    pickup_lng: zod_1.z.number().min(-180).max(180),
    drop_city: zod_1.z.string().min(2),
    drop_address: zod_1.z.string().min(2),
    drop_lat: zod_1.z.number().min(-90).max(90),
    drop_lng: zod_1.z.number().min(-180).max(180),
    goods_category: zod_1.z.string().min(2).max(80),
    goods_weight_kg: zod_1.z.number().positive(),
    goods_dimensions_ft: zod_1.z
        .object({ length: zod_1.z.number().positive(), width: zod_1.z.number().positive(), height: zod_1.z.number().positive() })
        .optional(),
    goods_photo_urls: zod_1.z.array(zod_1.z.string()).default([]),
    special_instructions: zod_1.z.string().max(500).optional(),
    offered_fare_inr: zod_1.z.number().positive().optional(),
});
exports.bookingRouter.post('/goods', auth_1.authenticate, (0, auth_1.requireRole)('customer'), (0, validate_1.validateBody)(goodsBookingSchema), async (req, res, next) => {
    try {
        const body = req.body;
        let trip = await repository_1.repo.findGoodsTripById(body.trip_id);
        if (!trip) {
            const allTrips = await repository_1.repo.listGoodsTrips();
            trip = allTrips.find(t => t.status === 'active') ?? allTrips[0];
        }
        if (!trip)
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');
        const route = await maps_routes_1.googleMapsService.computeRoute({
            origin: { lat: body.pickup_lat, lng: body.pickup_lng },
            destination: { lat: body.drop_lat, lng: body.drop_lng },
        });
        const match = (0, routeMatchingService_1.evaluateRouteCompatibility)(trip, {
            pickup: { lat: body.pickup_lat, lng: body.pickup_lng },
            drop: { lat: body.drop_lat, lng: body.drop_lng },
        });
        const commissionRule = await repository_1.repo.getCommissionRule('goods');
        const { booking, negotiation } = await repository_1.repo.createGoodsBookingAtomic({
            trip_id: trip.id,
            customer_id: req.user.id,
            pickup_city: body.pickup_city,
            pickup_address: body.pickup_address,
            pickup_lat: body.pickup_lat,
            pickup_lng: body.pickup_lng,
            drop_city: body.drop_city,
            drop_address: body.drop_address,
            drop_lat: body.drop_lat,
            drop_lng: body.drop_lng,
            road_distance_km: route.distanceKm,
            match_score_pct: match?.match_score_pct ?? null,
            goods_category: body.goods_category,
            goods_weight_kg: body.goods_weight_kg,
            goods_dimensions_ft: body.goods_dimensions_ft ?? null,
            goods_photo_urls: body.goods_photo_urls,
            special_instructions: body.special_instructions ?? null,
            offered_fare_inr: body.offered_fare_inr,
            commission_rule: commissionRule,
        });
        await (0, notifyHelper_1.notifyUser)({
            userId: trip.driver_id,
            title: 'New Goods Load Request',
            body: `${body.goods_weight_kg} kg (${body.goods_category}) from ${body.pickup_city} to ${body.drop_city}`,
            notificationType: 'booking_request',
            referenceType: 'booking',
            referenceId: booking.id,
        });
        (0, http_1.sendSuccess)(res, { booking, negotiation }, 'Goods booking request created', 201);
    }
    catch (err) {
        next(err);
    }
});
exports.bookingRouter.get('/', auth_1.authenticate, async (req, res, next) => {
    try {
        const typeParam = req.query.type;
        const type = typeParam === 'passenger' || typeParam === 'goods' ? typeParam : undefined;
        const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
        const filter = req.user.role === 'customer'
            ? { customerId: req.user.id, type, status }
            : req.user.role === 'driver'
                ? { driverId: req.user.id, type, status }
                : { type, status };
        const bookings = await repository_1.repo.listBookings(filter);
        (0, http_1.sendSuccess)(res, bookings);
    }
    catch (err) {
        next(err);
    }
});
exports.bookingRouter.get('/:bookingId', auth_1.authenticate, async (req, res, next) => {
    try {
        const booking = await repository_1.repo.findBookingById(String(req.params.bookingId));
        if (!booking)
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        if (req.user.role !== 'admin' &&
            booking.customer_id !== req.user.id &&
            booking.driver_id !== req.user.id) {
            throw new http_1.AppError(403, 'FORBIDDEN', 'Not authorized to view this booking');
        }
        const trip = booking.booking_type === 'passenger' && booking.passenger_trip_id
            ? await repository_1.repo.findPassengerTripById(booking.passenger_trip_id)
            : booking.goods_trip_id
                ? await repository_1.repo.findGoodsTripById(booking.goods_trip_id)
                : null;
        const [driverUser, customerUser, negotiations, payment] = await Promise.all([
            repository_1.repo.findUserById(booking.driver_id),
            repository_1.repo.findUserById(booking.customer_id),
            repository_1.repo.listNegotiations(booking.id),
            repository_1.repo.findPaymentByBookingId(booking.id),
        ]);
        const vehicle = trip ? await repository_1.repo.findVehicleById(trip.vehicle_id) : null;
        (0, http_1.sendSuccess)(res, {
            booking,
            trip,
            driver: driverUser
                ? { id: driverUser.id, full_name: driverUser.full_name, phone: driverUser.phone }
                : null,
            customer: customerUser
                ? { id: customerUser.id, full_name: customerUser.full_name, phone: customerUser.phone }
                : null,
            vehicle,
            negotiations,
            payment,
        });
    }
    catch (err) {
        next(err);
    }
});
exports.bookingRouter.post('/:bookingId/accept', auth_1.authenticate, (0, auth_1.requireRole)('driver'), auth_1.requireVerifiedDriver, async (req, res, next) => {
    try {
        const booking = await repository_1.repo.findBookingById(String(req.params.bookingId));
        if (!booking || booking.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        }
        if (booking.status !== 'pending') {
            throw new http_1.AppError(400, 'INVALID_STATUS', `Cannot accept booking in '${booking.status}' status`);
        }
        const payment = await repository_1.repo.findPaymentByBookingId(booking.id);
        const nextStatus = payment?.status === 'paid' ? 'confirmed' : 'accepted';
        const updated = await repository_1.repo.updateBooking(booking.id, { status: nextStatus });
        wsServer_1.wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'booking:status_changed', {
            booking_id: booking.id,
            booking_code: booking.booking_code,
            status: nextStatus,
        });
        await (0, notifyHelper_1.notifyUser)({
            userId: booking.customer_id,
            title: 'Booking Accepted',
            body: `Your booking ${booking.booking_code} has been accepted by the driver.`,
            notificationType: 'booking_accepted',
            referenceType: 'booking',
            referenceId: booking.id,
        });
        (0, http_1.sendSuccess)(res, { booking: updated }, 'Booking accepted');
    }
    catch (err) {
        next(err);
    }
});
exports.bookingRouter.post('/:bookingId/reject', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const booking = await repository_1.repo.findBookingById(String(req.params.bookingId));
        if (!booking || booking.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        }
        if (!['pending', 'accepted'].includes(booking.status)) {
            throw new http_1.AppError(400, 'INVALID_STATUS', 'Only pending or accepted bookings can be rejected');
        }
        const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Driver declined';
        await repository_1.repo.releaseBookingInventory(booking);
        const updated = await repository_1.repo.updateBooking(booking.id, {
            status: 'rejected',
            cancellation_reason: reason,
            cancelled_by: req.user.id,
            cancelled_at: new Date().toISOString(),
        });
        if (booking.booking_type === 'passenger' && booking.passenger_trip_id) {
            wsServer_1.wsHub.broadcastAll('seat:updated', {
                trip_id: booking.passenger_trip_id,
                seat_codes: booking.booked_seat_codes,
                status: 'available',
            });
        }
        wsServer_1.wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'booking:status_changed', {
            booking_id: booking.id,
            booking_code: booking.booking_code,
            status: 'rejected',
        });
        await (0, notifyHelper_1.notifyUser)({
            userId: booking.customer_id,
            title: 'Booking Rejected',
            body: `Booking ${booking.booking_code} was declined: ${reason}`,
            notificationType: 'booking_rejected',
            referenceType: 'booking',
            referenceId: booking.id,
        });
        (0, http_1.sendSuccess)(res, { booking: updated }, 'Booking rejected');
    }
    catch (err) {
        next(err);
    }
});
exports.bookingRouter.post('/:bookingId/cancel', auth_1.authenticate, async (req, res, next) => {
    try {
        const booking = await repository_1.repo.findBookingById(String(req.params.bookingId));
        if (!booking)
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        if (req.user.role !== 'admin' &&
            booking.customer_id !== req.user.id &&
            booking.driver_id !== req.user.id) {
            throw new http_1.AppError(403, 'FORBIDDEN', 'Not authorized to cancel this booking');
        }
        if (!['pending', 'accepted', 'confirmed'].includes(booking.status)) {
            throw new http_1.AppError(400, 'INVALID_STATUS', 'Cannot cancel booking in current status');
        }
        const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Cancelled by user';
        const payment = await repository_1.repo.findPaymentByBookingId(booking.id);
        const rule = await repository_1.repo.getCommissionRule(booking.booking_type);
        let refundAmount = 0;
        if (payment?.status === 'paid') {
            const feePct = req.user.id === booking.driver_id ? 0 : rule.cancellation_fee_pct;
            refundAmount = Number((payment.amount_inr * (1 - feePct / 100)).toFixed(2));
        }
        await repository_1.repo.releaseBookingInventory(booking);
        const updated = await repository_1.repo.updateBooking(booking.id, {
            status: 'cancelled',
            cancellation_reason: reason,
            cancelled_by: req.user.id,
            cancelled_at: new Date().toISOString(),
            refund_amount_inr: refundAmount,
        });
        if (booking.booking_type === 'passenger' && booking.passenger_trip_id) {
            wsServer_1.wsHub.broadcastAll('seat:updated', {
                trip_id: booking.passenger_trip_id,
                seat_codes: booking.booked_seat_codes,
                status: 'available',
            });
        }
        wsServer_1.wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'booking:status_changed', {
            booking_id: booking.id,
            booking_code: booking.booking_code,
            status: 'cancelled',
        });
        const otherUserId = req.user.id === booking.customer_id ? booking.driver_id : booking.customer_id;
        await (0, notifyHelper_1.notifyUser)({
            userId: otherUserId,
            title: 'Booking Cancelled',
            body: `Booking ${booking.booking_code} was cancelled: ${reason}`,
            notificationType: 'booking_cancelled',
            referenceType: 'booking',
            referenceId: booking.id,
        });
        (0, http_1.sendSuccess)(res, { booking: updated, refund_amount_inr: refundAmount }, 'Booking cancelled');
    }
    catch (err) {
        next(err);
    }
});
// ── Goods Negotiation ────────────────────────────────────
const negotiateSchema = zod_1.z.object({
    offered_amount_inr: zod_1.z.number().positive(),
    message: zod_1.z.string().max(400).optional(),
});
exports.bookingRouter.post('/:bookingId/negotiate', auth_1.authenticate, (0, validate_1.validateBody)(negotiateSchema), async (req, res, next) => {
    try {
        const booking = await repository_1.repo.findBookingById(String(req.params.bookingId));
        if (!booking)
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        if (booking.customer_id !== req.user.id && booking.driver_id !== req.user.id) {
            throw new http_1.AppError(403, 'FORBIDDEN', 'Only booking participants can negotiate');
        }
        if (booking.booking_type !== 'goods') {
            throw new http_1.AppError(400, 'NOT_NEGOTIABLE', 'Price negotiation is only for goods bookings');
        }
        const senderRole = req.user.id === booking.driver_id ? 'driver' : 'customer';
        const body = req.body;
        const negotiation = await repository_1.repo.createNegotiation({
            booking_id: booking.id,
            sender_id: req.user.id,
            sender_role: senderRole,
            offered_amount_inr: body.offered_amount_inr,
            message: body.message ?? null,
        });
        wsServer_1.wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'negotiation:new', {
            booking_id: booking.id,
            negotiation,
        });
        (0, http_1.sendSuccess)(res, { negotiation, booking }, 'Counter-offer sent', 201);
    }
    catch (err) {
        next(err);
    }
});
exports.bookingRouter.post('/:bookingId/negotiate/:negotiationId/respond', auth_1.authenticate, async (req, res, next) => {
    try {
        const booking = await repository_1.repo.findBookingById(String(req.params.bookingId));
        if (!booking)
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        if (booking.customer_id !== req.user.id && booking.driver_id !== req.user.id) {
            throw new http_1.AppError(403, 'FORBIDDEN', 'Only participants can respond');
        }
        const action = req.body?.action;
        if (action !== 'accept' && action !== 'reject') {
            throw new http_1.AppError(400, 'INVALID_ACTION', "action must be 'accept' or 'reject'");
        }
        const negotiations = await repository_1.repo.listNegotiations(booking.id);
        const neg = negotiations.find(n => n.id === req.params.negotiationId);
        if (!neg)
            throw new http_1.AppError(404, 'NEGOTIATION_NOT_FOUND', 'Negotiation entry not found');
        const updatedNeg = await repository_1.repo.updateNegotiationStatus(neg.id, action === 'accept' ? 'accepted' : 'rejected');
        let updatedBooking = booking;
        if (action === 'accept') {
            const rule = await repository_1.repo.getCommissionRule('goods');
            const newAgreed = Number(neg.offered_amount_inr);
            const commInr = Number(Math.max(rule.min_commission_inr, (newAgreed * rule.commission_pct) / 100).toFixed(2));
            updatedBooking =
                (await repository_1.repo.updateBooking(booking.id, {
                    agreed_fare_inr: newAgreed,
                    platform_commission_inr: commInr,
                    driver_payout_inr: Number(Math.max(0, newAgreed - commInr).toFixed(2)),
                    total_payable_inr: Number((newAgreed + booking.service_charge_inr).toFixed(2)),
                })) ?? booking;
        }
        (0, http_1.sendSuccess)(res, { negotiation: updatedNeg, booking: updatedBooking });
    }
    catch (err) {
        next(err);
    }
});
// ── Chat & Ratings ───────────────────────────────────────
exports.bookingRouter.get('/:bookingId/chat', auth_1.authenticate, async (req, res, next) => {
    try {
        const booking = await repository_1.repo.findBookingById(String(req.params.bookingId));
        if (!booking)
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        if (req.user.role !== 'admin' &&
            booking.customer_id !== req.user.id &&
            booking.driver_id !== req.user.id) {
            throw new http_1.AppError(403, 'FORBIDDEN', 'Access denied');
        }
        const messages = await repository_1.repo.listChatMessages(booking.id);
        (0, http_1.sendSuccess)(res, messages);
    }
    catch (err) {
        next(err);
    }
});
exports.bookingRouter.post('/:bookingId/chat', auth_1.authenticate, async (req, res, next) => {
    try {
        const booking = await repository_1.repo.findBookingById(String(req.params.bookingId));
        if (!booking)
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        if (booking.customer_id !== req.user.id && booking.driver_id !== req.user.id) {
            throw new http_1.AppError(403, 'FORBIDDEN', 'Only booking participants can chat');
        }
        const message = String(req.body?.message ?? '').trim();
        if (!message)
            throw new http_1.AppError(400, 'EMPTY_MESSAGE', 'Message cannot be empty');
        const msg = await repository_1.repo.createChatMessage({
            booking_id: booking.id,
            sender_id: req.user.id,
            sender_role: req.user.role,
            message,
            message_type: req.body?.message_type === 'location' ? 'location' : 'text',
        });
        wsServer_1.wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'chat:message', {
            booking_id: booking.id,
            message: msg,
        });
        (0, http_1.sendSuccess)(res, msg, 'Message sent', 201);
    }
    catch (err) {
        next(err);
    }
});
const ratingSchema = zod_1.z.object({
    rating: zod_1.z.number().int().min(1).max(5),
    comment: zod_1.z.string().max(600).optional(),
});
exports.bookingRouter.post('/:bookingId/rating', auth_1.authenticate, (0, auth_1.requireRole)('customer'), (0, validate_1.validateBody)(ratingSchema), async (req, res, next) => {
    try {
        const booking = await repository_1.repo.findBookingById(String(req.params.bookingId));
        if (!booking || booking.customer_id !== req.user.id) {
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        }
        if (booking.status !== 'completed') {
            throw new http_1.AppError(400, 'BOOKING_NOT_COMPLETED', 'Ratings can only be submitted after trip completion');
        }
        const body = req.body;
        const rating = await repository_1.repo.createRating({
            booking_id: booking.id,
            reviewer_id: req.user.id,
            reviewee_id: booking.driver_id,
            rating: body.rating,
            comment: body.comment ?? null,
        });
        (0, http_1.sendSuccess)(res, rating, 'Rating submitted', 201);
    }
    catch (err) {
        next(err);
    }
});
// ── Complaints ───────────────────────────────────────────
const complaintSchema = zod_1.z.object({
    booking_id: zod_1.z.string().uuid().optional().nullable(),
    against_user_id: zod_1.z.string().uuid().optional().nullable(),
    subject: zod_1.z.string().min(3).max(180),
    description: zod_1.z.string().min(5).max(2000),
});
exports.complaintRouter.post('/', auth_1.authenticate, (0, validate_1.validateBody)(complaintSchema), async (req, res, next) => {
    try {
        const body = req.body;
        const created = await repository_1.repo.createComplaint({
            booking_id: body.booking_id ?? null,
            reporter_id: req.user.id,
            against_user_id: body.against_user_id ?? null,
            subject: body.subject,
            description: body.description,
        });
        (0, http_1.sendSuccess)(res, created, 'Complaint registered', 201);
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=booking.routes.js.map