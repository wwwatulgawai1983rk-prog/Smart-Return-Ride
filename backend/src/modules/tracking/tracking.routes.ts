import { Router } from 'express';
import { z } from 'zod';
import { AppError, sendSuccess } from '../../common/http';
import { repo } from '../../db/repository';
import { authenticate, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { wsHub } from '../../ws/wsServer';
import { geodesicMeters } from '../../../../google_maps/polyline';

export const trackingRouter = Router();

const locationUpdateSchema = z.object({
  trip_type: z.enum(['passenger', 'goods']),
  trip_id: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading_deg: z.number().min(0).max(360).default(0),
  speed_kmph: z.number().min(0).max(200).default(0),
  accuracy_m: z.number().min(0).optional().nullable(),
});

trackingRouter.post(
  '/location',
  authenticate,
  requireRole('driver'),
  validateBody(locationUpdateSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof locationUpdateSchema>;
      const trip =
        body.trip_type === 'passenger'
          ? await repo.findPassengerTripById(body.trip_id)
          : await repo.findGoodsTripById(body.trip_id);
      if (!trip || trip.driver_id !== req.user!.id) {
        throw new AppError(404, 'TRIP_NOT_FOUND', 'Trip not found');
      }
      if (!['active', 'ongoing'].includes(trip.status)) {
        throw new AppError(
          403,
          'TRACKING_STOPPED',
          'Location sharing is disabled once a trip is completed or cancelled'
        );
      }

      if (!trip.live_tracking_enabled) {
        if (body.trip_type === 'passenger') {
          await repo.updatePassengerTrip(trip.id, { live_tracking_enabled: true });
        } else {
          await repo.updateGoodsTrip(trip.id, { live_tracking_enabled: true });
        }
      }

      const loc = await repo.recordLiveLocation({
        driver_id: req.user!.id,
        trip_type: body.trip_type,
        trip_id: body.trip_id,
        lat: body.lat,
        lng: body.lng,
        heading_deg: body.heading_deg,
        speed_kmph: body.speed_kmph,
        accuracy_m: body.accuracy_m ?? null,
        is_sharing: true,
      });

      const activeSubscribers = wsHub.broadcastLocation(loc);
      sendSuccess(res, { recorded: true, active_subscribers: activeSubscribers });
    } catch (err) {
      next(err);
    }
  }
);

trackingRouter.post('/stop', authenticate, requireRole('driver'), async (req, res, next) => {
  try {
    const tripType = req.body?.trip_type === 'goods' ? 'goods' : 'passenger';
    const tripId = String(req.body?.trip_id ?? '');
    const trip =
      tripType === 'passenger'
        ? await repo.findPassengerTripById(tripId)
        : await repo.findGoodsTripById(tripId);
    if (!trip || trip.driver_id !== req.user!.id) {
      throw new AppError(404, 'TRIP_NOT_FOUND', 'Trip not found');
    }

    if (tripType === 'passenger') {
      await repo.updatePassengerTrip(trip.id, { live_tracking_enabled: false });
    } else {
      await repo.updateGoodsTrip(trip.id, { live_tracking_enabled: false });
    }
    await repo.stopTrackingForTrip(trip.id);
    wsHub.broadcastTrackingStopped(trip.id, 'driver_stopped');
    sendSuccess(res, { stopped: true });
  } catch (err) {
    next(err);
  }
});

trackingRouter.get('/bookings/:bookingId/live', authenticate, async (req, res, next) => {
  try {
    const booking = await repo.findBookingById(String(req.params.bookingId));
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (
      req.user!.role !== 'admin' &&
      booking.customer_id !== req.user!.id &&
      booking.driver_id !== req.user!.id
    ) {
      throw new AppError(403, 'TRACKING_FORBIDDEN', 'Not authorized to view this booking location');
    }
    if (!['accepted', 'confirmed', 'ongoing'].includes(booking.status)) {
      throw new AppError(
        403,
        'TRACKING_FORBIDDEN',
        'Live tracking is only available for active/confirmed bookings'
      );
    }

    const tripId = booking.passenger_trip_id ?? booking.goods_trip_id;
    const trip =
      booking.booking_type === 'passenger' && booking.passenger_trip_id
        ? await repo.findPassengerTripById(booking.passenger_trip_id)
        : booking.goods_trip_id
          ? await repo.findGoodsTripById(booking.goods_trip_id)
          : null;

    if (!trip || ['completed', 'cancelled'].includes(trip.status)) {
      throw new AppError(
        403,
        'TRACKING_FORBIDDEN',
        'Trip is completed or cancelled; live location privacy control active'
      );
    }

    const latest = tripId ? await repo.getLatestLocationForTrip(tripId) : null;
    if (!latest || !latest.is_sharing) {
      sendSuccess(res, {
        is_sharing: false,
        lat: null,
        lng: null,
        heading_deg: 0,
        speed_kmph: 0,
        recorded_at: null,
        eta_mins: null,
        remaining_distance_km: null,
      });
      return;
    }

    // Approximate remaining corridor distance along drop point using road factor 1.2x
    const straightKm =
      geodesicMeters(
        { lat: latest.lat, lng: latest.lng },
        { lat: booking.drop_lat, lng: booking.drop_lng }
      ) / 1000;
    const remainingKm = Number((straightKm * 1.18).toFixed(2));
    const avgSpeed = latest.speed_kmph > 10 ? latest.speed_kmph : 48;
    const etaMins = Math.max(1, Math.round((remainingKm / avgSpeed) * 60));

    sendSuccess(res, {
      is_sharing: true,
      lat: latest.lat,
      lng: latest.lng,
      heading_deg: latest.heading_deg,
      speed_kmph: latest.speed_kmph,
      recorded_at: latest.recorded_at,
      eta_mins: etaMins,
      remaining_distance_km: remainingKm,
    });
  } catch (err) {
    next(err);
  }
});
