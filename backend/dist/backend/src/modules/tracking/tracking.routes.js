"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.trackingRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../common/http");
const repository_1 = require("../../db/repository");
const auth_1 = require("../../middleware/auth");
const validate_1 = require("../../middleware/validate");
const wsServer_1 = require("../../ws/wsServer");
const polyline_1 = require("../../../../google_maps/polyline");
exports.trackingRouter = (0, express_1.Router)();
const locationUpdateSchema = zod_1.z.object({
    trip_type: zod_1.z.enum(['passenger', 'goods']),
    trip_id: zod_1.z.string().uuid(),
    lat: zod_1.z.number().min(-90).max(90),
    lng: zod_1.z.number().min(-180).max(180),
    heading_deg: zod_1.z.number().min(0).max(360).default(0),
    speed_kmph: zod_1.z.number().min(0).max(200).default(0),
    accuracy_m: zod_1.z.number().min(0).optional().nullable(),
});
exports.trackingRouter.post('/location', auth_1.authenticate, (0, auth_1.requireRole)('driver'), (0, validate_1.validateBody)(locationUpdateSchema), async (req, res, next) => {
    try {
        const body = req.body;
        const trip = body.trip_type === 'passenger'
            ? await repository_1.repo.findPassengerTripById(body.trip_id)
            : await repository_1.repo.findGoodsTripById(body.trip_id);
        if (!trip || trip.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Trip not found');
        }
        if (!['active', 'ongoing'].includes(trip.status)) {
            throw new http_1.AppError(403, 'TRACKING_STOPPED', 'Location sharing is disabled once a trip is completed or cancelled');
        }
        if (!trip.live_tracking_enabled) {
            if (body.trip_type === 'passenger') {
                await repository_1.repo.updatePassengerTrip(trip.id, { live_tracking_enabled: true });
            }
            else {
                await repository_1.repo.updateGoodsTrip(trip.id, { live_tracking_enabled: true });
            }
        }
        const loc = await repository_1.repo.recordLiveLocation({
            driver_id: req.user.id,
            trip_type: body.trip_type,
            trip_id: body.trip_id,
            lat: body.lat,
            lng: body.lng,
            heading_deg: body.heading_deg,
            speed_kmph: body.speed_kmph,
            accuracy_m: body.accuracy_m ?? null,
            is_sharing: true,
        });
        const activeSubscribers = wsServer_1.wsHub.broadcastLocation(loc);
        (0, http_1.sendSuccess)(res, { recorded: true, active_subscribers: activeSubscribers });
    }
    catch (err) {
        next(err);
    }
});
exports.trackingRouter.post('/stop', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const tripType = req.body?.trip_type === 'goods' ? 'goods' : 'passenger';
        const tripId = String(req.body?.trip_id ?? '');
        const trip = tripType === 'passenger'
            ? await repository_1.repo.findPassengerTripById(tripId)
            : await repository_1.repo.findGoodsTripById(tripId);
        if (!trip || trip.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Trip not found');
        }
        if (tripType === 'passenger') {
            await repository_1.repo.updatePassengerTrip(trip.id, { live_tracking_enabled: false });
        }
        else {
            await repository_1.repo.updateGoodsTrip(trip.id, { live_tracking_enabled: false });
        }
        await repository_1.repo.stopTrackingForTrip(trip.id);
        wsServer_1.wsHub.broadcastTrackingStopped(trip.id, 'driver_stopped');
        (0, http_1.sendSuccess)(res, { stopped: true });
    }
    catch (err) {
        next(err);
    }
});
exports.trackingRouter.get('/bookings/:bookingId/live', auth_1.authenticate, async (req, res, next) => {
    try {
        const booking = await repository_1.repo.findBookingById(String(req.params.bookingId));
        if (!booking)
            throw new http_1.AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        if (req.user.role !== 'admin' &&
            booking.customer_id !== req.user.id &&
            booking.driver_id !== req.user.id) {
            throw new http_1.AppError(403, 'TRACKING_FORBIDDEN', 'Not authorized to view this booking location');
        }
        if (!['accepted', 'confirmed', 'ongoing'].includes(booking.status)) {
            throw new http_1.AppError(403, 'TRACKING_FORBIDDEN', 'Live tracking is only available for active/confirmed bookings');
        }
        const tripId = booking.passenger_trip_id ?? booking.goods_trip_id;
        const trip = booking.booking_type === 'passenger' && booking.passenger_trip_id
            ? await repository_1.repo.findPassengerTripById(booking.passenger_trip_id)
            : booking.goods_trip_id
                ? await repository_1.repo.findGoodsTripById(booking.goods_trip_id)
                : null;
        if (!trip || ['completed', 'cancelled'].includes(trip.status)) {
            throw new http_1.AppError(403, 'TRACKING_FORBIDDEN', 'Trip is completed or cancelled; live location privacy control active');
        }
        const latest = tripId ? await repository_1.repo.getLatestLocationForTrip(tripId) : null;
        if (!latest || !latest.is_sharing) {
            (0, http_1.sendSuccess)(res, {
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
        const straightKm = (0, polyline_1.geodesicMeters)({ lat: latest.lat, lng: latest.lng }, { lat: booking.drop_lat, lng: booking.drop_lng }) / 1000;
        const remainingKm = Number((straightKm * 1.18).toFixed(2));
        const avgSpeed = latest.speed_kmph > 10 ? latest.speed_kmph : 48;
        const etaMins = Math.max(1, Math.round((remainingKm / avgSpeed) * 60));
        (0, http_1.sendSuccess)(res, {
            is_sharing: true,
            lat: latest.lat,
            lng: latest.lng,
            heading_deg: latest.heading_deg,
            speed_kmph: latest.speed_kmph,
            recorded_at: latest.recorded_at,
            eta_mins: etaMins,
            remaining_distance_km: remainingKm,
        });
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=tracking.routes.js.map