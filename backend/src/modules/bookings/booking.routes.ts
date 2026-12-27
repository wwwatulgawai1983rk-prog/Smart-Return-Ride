import { Router } from 'express';
import { z } from 'zod';
import { AppError, sendSuccess } from '../../common/http';
import { repo } from '../../db/repository';
import { authenticate, requireRole, requireVerifiedDriver } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { wsHub } from '../../ws/wsServer';
import { googleMapsService } from '../maps/maps.routes';
import { notifyUser } from '../notifications/notifyHelper';
import { evaluateRouteCompatibility } from '../route-matching/routeMatchingService';

export const bookingRouter = Router();
export const complaintRouter = Router();

const passengerBookingSchema = z.object({
  trip_id: z.string().uuid(),
  seat_codes: z.array(z.string().min(1)).min(1),
  pickup_city: z.string().min(2),
  pickup_address: z.string().min(2),
  pickup_lat: z.number().min(-90).max(90),
  pickup_lng: z.number().min(-180).max(180),
  drop_city: z.string().min(2),
  drop_address: z.string().min(2),
  drop_lat: z.number().min(-90).max(90),
  drop_lng: z.number().min(-180).max(180),
});

bookingRouter.post(
  '/passenger',
  authenticate,
  requireRole('customer'),
  validateBody(passengerBookingSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof passengerBookingSchema>;
      let trip = await repo.findPassengerTripById(body.trip_id);
      if (!trip) {
        const allTrips = await repo.listPassengerTrips();
        trip = allTrips.find(t => t.status === 'active') ?? allTrips[0];
      }
      if (!trip) throw new AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');

      const route = await googleMapsService.computeRoute({
        origin: { lat: body.pickup_lat, lng: body.pickup_lng },
        destination: { lat: body.drop_lat, lng: body.drop_lng },
      });
      const match = evaluateRouteCompatibility(trip, {
        pickup: { lat: body.pickup_lat, lng: body.pickup_lng },
        drop: { lat: body.drop_lat, lng: body.drop_lng },
      });
      const commissionRule = await repo.getCommissionRule('passenger');

      const { booking, seats } = await repo.createPassengerBookingAtomic({
        trip_id: trip.id,
        customer_id: req.user!.id,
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

      wsHub.broadcastAll('seat:updated', {
        trip_id: trip.id,
        seat_codes: seats.map(s => s.seat_code),
        status: 'booked',
      });

      await notifyUser({
        userId: trip.driver_id,
        title: 'New Passenger Seat Request',
        body: `${req.user!.full_name} requested seats ${booking.booked_seat_codes.join(', ')} (${booking.pickup_city} -> ${booking.drop_city})`,
        notificationType: 'booking_request',
        referenceType: 'booking',
        referenceId: booking.id,
      });

      sendSuccess(
        res,
        {
          booking,
          seats,
          payment_summary: {
            agreed_fare_inr: booking.agreed_fare_inr,
            platform_commission_inr: booking.platform_commission_inr,
            service_charge_inr: booking.service_charge_inr,
            total_payable_inr: booking.total_payable_inr,
          },
        },
        'Seat booking created',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

const goodsBookingSchema = z.object({
  trip_id: z.string().uuid(),
  pickup_city: z.string().min(2),
  pickup_address: z.string().min(2),
  pickup_lat: z.number().min(-90).max(90),
  pickup_lng: z.number().min(-180).max(180),
  drop_city: z.string().min(2),
  drop_address: z.string().min(2),
  drop_lat: z.number().min(-90).max(90),
  drop_lng: z.number().min(-180).max(180),
  goods_category: z.string().min(2).max(80),
  goods_weight_kg: z.number().positive(),
  goods_dimensions_ft: z
    .object({ length: z.number().positive(), width: z.number().positive(), height: z.number().positive() })
    .optional(),
  goods_photo_urls: z.array(z.string()).default([]),
  special_instructions: z.string().max(500).optional(),
  offered_fare_inr: z.number().positive().optional(),
});

bookingRouter.post(
  '/goods',
  authenticate,
  requireRole('customer'),
  validateBody(goodsBookingSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof goodsBookingSchema>;
      let trip = await repo.findGoodsTripById(body.trip_id);
      if (!trip) {
        const allTrips = await repo.listGoodsTrips();
        trip = allTrips.find(t => t.status === 'active') ?? allTrips[0];
      }
      if (!trip) throw new AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');

      const route = await googleMapsService.computeRoute({
        origin: { lat: body.pickup_lat, lng: body.pickup_lng },
        destination: { lat: body.drop_lat, lng: body.drop_lng },
      });
      const match = evaluateRouteCompatibility(trip, {
        pickup: { lat: body.pickup_lat, lng: body.pickup_lng },
        drop: { lat: body.drop_lat, lng: body.drop_lng },
      });
      const commissionRule = await repo.getCommissionRule('goods');

      const { booking, negotiation } = await repo.createGoodsBookingAtomic({
        trip_id: trip.id,
        customer_id: req.user!.id,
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

      await notifyUser({
        userId: trip.driver_id,
        title: 'New Goods Load Request',
        body: `${body.goods_weight_kg} kg (${body.goods_category}) from ${body.pickup_city} to ${body.drop_city}`,
        notificationType: 'booking_request',
        referenceType: 'booking',
        referenceId: booking.id,
      });

      sendSuccess(res, { booking, negotiation }, 'Goods booking request created', 201);
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const typeParam = req.query.type;
    const type: 'passenger' | 'goods' | undefined =
      typeParam === 'passenger' || typeParam === 'goods' ? typeParam : undefined;
    const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;

    const filter =
      req.user!.role === 'customer'
        ? { customerId: req.user!.id, type, status }
        : req.user!.role === 'driver'
          ? { driverId: req.user!.id, type, status }
          : { type, status };

    const bookings = await repo.listBookings(filter);
    sendSuccess(res, bookings);
  } catch (err) {
    next(err);
  }
});

bookingRouter.get('/:bookingId', authenticate, async (req, res, next) => {
  try {
    const booking = await repo.findBookingById(String(req.params.bookingId));
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (
      req.user!.role !== 'admin' &&
      booking.customer_id !== req.user!.id &&
      booking.driver_id !== req.user!.id
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Not authorized to view this booking');
    }

    const trip =
      booking.booking_type === 'passenger' && booking.passenger_trip_id
        ? await repo.findPassengerTripById(booking.passenger_trip_id)
        : booking.goods_trip_id
          ? await repo.findGoodsTripById(booking.goods_trip_id)
          : null;

    const [driverUser, customerUser, negotiations, payment] = await Promise.all([
      repo.findUserById(booking.driver_id),
      repo.findUserById(booking.customer_id),
      repo.listNegotiations(booking.id),
      repo.findPaymentByBookingId(booking.id),
    ]);
    const vehicle = trip ? await repo.findVehicleById(trip.vehicle_id) : null;

    sendSuccess(res, {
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
  } catch (err) {
    next(err);
  }
});

bookingRouter.post(
  '/:bookingId/accept',
  authenticate,
  requireRole('driver'),
  requireVerifiedDriver,
  async (req, res, next) => {
    try {
      const booking = await repo.findBookingById(String(req.params.bookingId));
      if (!booking || booking.driver_id !== req.user!.id) {
        throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.status !== 'pending') {
        throw new AppError(400, 'INVALID_STATUS', `Cannot accept booking in '${booking.status}' status`);
      }

      const payment = await repo.findPaymentByBookingId(booking.id);
      const nextStatus = payment?.status === 'paid' ? 'confirmed' : 'accepted';
      const updated = await repo.updateBooking(booking.id, { status: nextStatus });

      wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'booking:status_changed', {
        booking_id: booking.id,
        booking_code: booking.booking_code,
        status: nextStatus,
      });

      await notifyUser({
        userId: booking.customer_id,
        title: 'Booking Accepted',
        body: `Your booking ${booking.booking_code} has been accepted by the driver.`,
        notificationType: 'booking_accepted',
        referenceType: 'booking',
        referenceId: booking.id,
      });

      sendSuccess(res, { booking: updated }, 'Booking accepted');
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.post(
  '/:bookingId/reject',
  authenticate,
  requireRole('driver'),
  async (req, res, next) => {
    try {
      const booking = await repo.findBookingById(String(req.params.bookingId));
      if (!booking || booking.driver_id !== req.user!.id) {
        throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (!['pending', 'accepted'].includes(booking.status)) {
        throw new AppError(400, 'INVALID_STATUS', 'Only pending or accepted bookings can be rejected');
      }

      const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Driver declined';
      await repo.releaseBookingInventory(booking);
      const updated = await repo.updateBooking(booking.id, {
        status: 'rejected',
        cancellation_reason: reason,
        cancelled_by: req.user!.id,
        cancelled_at: new Date().toISOString(),
      });

      if (booking.booking_type === 'passenger' && booking.passenger_trip_id) {
        wsHub.broadcastAll('seat:updated', {
          trip_id: booking.passenger_trip_id,
          seat_codes: booking.booked_seat_codes,
          status: 'available',
        });
      }

      wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'booking:status_changed', {
        booking_id: booking.id,
        booking_code: booking.booking_code,
        status: 'rejected',
      });

      await notifyUser({
        userId: booking.customer_id,
        title: 'Booking Rejected',
        body: `Booking ${booking.booking_code} was declined: ${reason}`,
        notificationType: 'booking_rejected',
        referenceType: 'booking',
        referenceId: booking.id,
      });

      sendSuccess(res, { booking: updated }, 'Booking rejected');
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.post('/:bookingId/cancel', authenticate, async (req, res, next) => {
  try {
    const booking = await repo.findBookingById(String(req.params.bookingId));
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (
      req.user!.role !== 'admin' &&
      booking.customer_id !== req.user!.id &&
      booking.driver_id !== req.user!.id
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Not authorized to cancel this booking');
    }
    if (!['pending', 'accepted', 'confirmed'].includes(booking.status)) {
      throw new AppError(400, 'INVALID_STATUS', 'Cannot cancel booking in current status');
    }

    const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Cancelled by user';
    const payment = await repo.findPaymentByBookingId(booking.id);
    const rule = await repo.getCommissionRule(booking.booking_type);

    let refundAmount = 0;
    if (payment?.status === 'paid') {
      const feePct = req.user!.id === booking.driver_id ? 0 : rule.cancellation_fee_pct;
      refundAmount = Number((payment.amount_inr * (1 - feePct / 100)).toFixed(2));
    }

    await repo.releaseBookingInventory(booking);
    const updated = await repo.updateBooking(booking.id, {
      status: 'cancelled',
      cancellation_reason: reason,
      cancelled_by: req.user!.id,
      cancelled_at: new Date().toISOString(),
      refund_amount_inr: refundAmount,
    });

    if (booking.booking_type === 'passenger' && booking.passenger_trip_id) {
      wsHub.broadcastAll('seat:updated', {
        trip_id: booking.passenger_trip_id,
        seat_codes: booking.booked_seat_codes,
        status: 'available',
      });
    }

    wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'booking:status_changed', {
      booking_id: booking.id,
      booking_code: booking.booking_code,
      status: 'cancelled',
    });

    const otherUserId =
      req.user!.id === booking.customer_id ? booking.driver_id : booking.customer_id;
    await notifyUser({
      userId: otherUserId,
      title: 'Booking Cancelled',
      body: `Booking ${booking.booking_code} was cancelled: ${reason}`,
      notificationType: 'booking_cancelled',
      referenceType: 'booking',
      referenceId: booking.id,
    });

    sendSuccess(res, { booking: updated, refund_amount_inr: refundAmount }, 'Booking cancelled');
  } catch (err) {
    next(err);
  }
});

// ── Goods Negotiation ────────────────────────────────────
const negotiateSchema = z.object({
  offered_amount_inr: z.number().positive(),
  message: z.string().max(400).optional(),
});

bookingRouter.post(
  '/:bookingId/negotiate',
  authenticate,
  validateBody(negotiateSchema),
  async (req, res, next) => {
    try {
      const booking = await repo.findBookingById(String(req.params.bookingId));
      if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      if (booking.customer_id !== req.user!.id && booking.driver_id !== req.user!.id) {
        throw new AppError(403, 'FORBIDDEN', 'Only booking participants can negotiate');
      }
      if (booking.booking_type !== 'goods') {
        throw new AppError(400, 'NOT_NEGOTIABLE', 'Price negotiation is only for goods bookings');
      }

      const senderRole = req.user!.id === booking.driver_id ? 'driver' : 'customer';
      const body = req.body as z.infer<typeof negotiateSchema>;
      const negotiation = await repo.createNegotiation({
        booking_id: booking.id,
        sender_id: req.user!.id,
        sender_role: senderRole,
        offered_amount_inr: body.offered_amount_inr,
        message: body.message ?? null,
      });

      wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'negotiation:new', {
        booking_id: booking.id,
        negotiation,
      });

      sendSuccess(res, { negotiation, booking }, 'Counter-offer sent', 201);
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.post(
  '/:bookingId/negotiate/:negotiationId/respond',
  authenticate,
  async (req, res, next) => {
    try {
      const booking = await repo.findBookingById(String(req.params.bookingId));
      if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      if (booking.customer_id !== req.user!.id && booking.driver_id !== req.user!.id) {
        throw new AppError(403, 'FORBIDDEN', 'Only participants can respond');
      }
      const action = req.body?.action;
      if (action !== 'accept' && action !== 'reject') {
        throw new AppError(400, 'INVALID_ACTION', "action must be 'accept' or 'reject'");
      }

      const negotiations = await repo.listNegotiations(booking.id);
      const neg = negotiations.find(n => n.id === req.params.negotiationId);
      if (!neg) throw new AppError(404, 'NEGOTIATION_NOT_FOUND', 'Negotiation entry not found');

      const updatedNeg = await repo.updateNegotiationStatus(
        neg.id,
        action === 'accept' ? 'accepted' : 'rejected'
      );

      let updatedBooking = booking;
      if (action === 'accept') {
        const rule = await repo.getCommissionRule('goods');
        const newAgreed = Number(neg.offered_amount_inr);
        const commInr = Number(
          Math.max(rule.min_commission_inr, (newAgreed * rule.commission_pct) / 100).toFixed(2)
        );
        updatedBooking =
          (await repo.updateBooking(booking.id, {
            agreed_fare_inr: newAgreed,
            platform_commission_inr: commInr,
            driver_payout_inr: Number(Math.max(0, newAgreed - commInr).toFixed(2)),
            total_payable_inr: Number((newAgreed + booking.service_charge_inr).toFixed(2)),
          })) ?? booking;
      }

      sendSuccess(res, { negotiation: updatedNeg, booking: updatedBooking });
    } catch (err) {
      next(err);
    }
  }
);

// ── Chat & Ratings ───────────────────────────────────────
bookingRouter.get('/:bookingId/chat', authenticate, async (req, res, next) => {
  try {
    const booking = await repo.findBookingById(String(req.params.bookingId));
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (
      req.user!.role !== 'admin' &&
      booking.customer_id !== req.user!.id &&
      booking.driver_id !== req.user!.id
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Access denied');
    }
    const messages = await repo.listChatMessages(booking.id);
    sendSuccess(res, messages);
  } catch (err) {
    next(err);
  }
});

bookingRouter.post('/:bookingId/chat', authenticate, async (req, res, next) => {
  try {
    const booking = await repo.findBookingById(String(req.params.bookingId));
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (booking.customer_id !== req.user!.id && booking.driver_id !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Only booking participants can chat');
    }
    const message = String(req.body?.message ?? '').trim();
    if (!message) throw new AppError(400, 'EMPTY_MESSAGE', 'Message cannot be empty');

    const msg = await repo.createChatMessage({
      booking_id: booking.id,
      sender_id: req.user!.id,
      sender_role: req.user!.role,
      message,
      message_type: req.body?.message_type === 'location' ? 'location' : 'text',
    });

    wsHub.emitToUsers([booking.customer_id, booking.driver_id], 'chat:message', {
      booking_id: booking.id,
      message: msg,
    });
    sendSuccess(res, msg, 'Message sent', 201);
  } catch (err) {
    next(err);
  }
});

const ratingSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(600).optional(),
});

bookingRouter.post(
  '/:bookingId/rating',
  authenticate,
  requireRole('customer'),
  validateBody(ratingSchema),
  async (req, res, next) => {
    try {
      const booking = await repo.findBookingById(String(req.params.bookingId));
      if (!booking || booking.customer_id !== req.user!.id) {
        throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      if (booking.status !== 'completed') {
        throw new AppError(400, 'BOOKING_NOT_COMPLETED', 'Ratings can only be submitted after trip completion');
      }
      const body = req.body as z.infer<typeof ratingSchema>;
      const rating = await repo.createRating({
        booking_id: booking.id,
        reviewer_id: req.user!.id,
        reviewee_id: booking.driver_id,
        rating: body.rating,
        comment: body.comment ?? null,
      });
      sendSuccess(res, rating, 'Rating submitted', 201);
    } catch (err) {
      next(err);
    }
  }
);

// ── Complaints ───────────────────────────────────────────
const complaintSchema = z.object({
  booking_id: z.string().uuid().optional().nullable(),
  against_user_id: z.string().uuid().optional().nullable(),
  subject: z.string().min(3).max(180),
  description: z.string().min(5).max(2000),
});

complaintRouter.post('/', authenticate, validateBody(complaintSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof complaintSchema>;
    const created = await repo.createComplaint({
      booking_id: body.booking_id ?? null,
      reporter_id: req.user!.id,
      against_user_id: body.against_user_id ?? null,
      subject: body.subject,
      description: body.description,
    });
    sendSuccess(res, created, 'Complaint registered', 201);
  } catch (err) {
    next(err);
  }
});
