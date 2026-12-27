"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tripRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../common/http");
const repository_1 = require("../../db/repository");
const auth_1 = require("../../middleware/auth");
const validate_1 = require("../../middleware/validate");
const wsServer_1 = require("../../ws/wsServer");
const maps_routes_1 = require("../maps/maps.routes");
const routeMatchingService_1 = require("../route-matching/routeMatchingService");
exports.tripRouter = (0, express_1.Router)();
const stopSchema = zod_1.z.object({
    order: zod_1.z.number().int().min(1),
    city: zod_1.z.string().min(2).max(100),
    address: zod_1.z.string().min(2),
    lat: zod_1.z.number().min(-90).max(90),
    lng: zod_1.z.number().min(-180).max(180),
    eta_offset_mins: zod_1.z.number().int().min(0).default(0),
});
const createPassengerTripSchema = zod_1.z.object({
    vehicle_id: zod_1.z.string().uuid(),
    trip_type: zod_1.z.enum(['empty_return', 'partially_loaded', 'normal']).default('empty_return'),
    origin_city: zod_1.z.string().min(2).max(100),
    origin_address: zod_1.z.string().min(2),
    origin_lat: zod_1.z.number().min(-90).max(90),
    origin_lng: zod_1.z.number().min(-180).max(180),
    destination_city: zod_1.z.string().min(2).max(100),
    destination_address: zod_1.z.string().min(2),
    destination_lat: zod_1.z.number().min(-90).max(90),
    destination_lng: zod_1.z.number().min(-180).max(180),
    intermediate_stops: zod_1.z.array(stopSchema).default([]),
    departure_time: zod_1.z.string().datetime(),
    price_per_seat_inr: zod_1.z.number().positive(),
    seat_prices: zod_1.z.record(zod_1.z.string(), zod_1.z.number().positive()).optional(),
    pickup_drop_flexibility: zod_1.z
        .enum(['exact_stops', 'corridor_stops', 'doorstep_minor_detour'])
        .default('corridor_stops'),
    notes: zod_1.z.string().max(1000).optional().nullable(),
});
// ── Passenger Trip Driver Endpoints ──────────────────────
exports.tripRouter.post('/passenger', auth_1.authenticate, (0, auth_1.requireRole)('driver'), auth_1.requireVerifiedDriver, (0, validate_1.validateBody)(createPassengerTripSchema), async (req, res, next) => {
    try {
        const body = req.body;
        const vehicle = await repository_1.repo.findVehicleById(body.vehicle_id);
        if (!vehicle || vehicle.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
        }
        if (vehicle.vehicle_type !== 'passenger') {
            throw new http_1.AppError(400, 'WRONG_VEHICLE_TYPE', 'Selected vehicle is not a passenger vehicle');
        }
        const category = await repository_1.repo.findVehicleCategoryById(vehicle.category_id);
        const seatLayout = vehicle.rc_seat_layout ?? category?.default_seat_layout;
        if (!seatLayout) {
            throw new http_1.AppError(400, 'SEAT_LAYOUT_MISSING', 'Vehicle RC seat layout is missing');
        }
        const route = await maps_routes_1.googleMapsService.computeRoute({
            origin: { lat: body.origin_lat, lng: body.origin_lng },
            destination: { lat: body.destination_lat, lng: body.destination_lng },
            intermediates: body.intermediate_stops
                .slice()
                .sort((a, b) => a.order - b.order)
                .map(s => ({ lat: s.lat, lng: s.lng })),
        });
        const bookableCount = seatLayout.seats.filter(s => s.bookable).length;
        const { trip, seats } = await repository_1.repo.createPassengerTrip({
            driver_id: req.user.id,
            vehicle_id: vehicle.id,
            trip_type: body.trip_type,
            status: 'active',
            origin_city: body.origin_city,
            origin_address: body.origin_address,
            origin_lat: body.origin_lat,
            origin_lng: body.origin_lng,
            destination_city: body.destination_city,
            destination_address: body.destination_address,
            destination_lat: body.destination_lat,
            destination_lng: body.destination_lng,
            intermediate_stops: body.intermediate_stops,
            route_polyline: route.encodedPolyline,
            road_distance_km: route.distanceKm,
            estimated_duration_mins: route.durationMinutes,
            departure_time: body.departure_time,
            seat_layout_snapshot: seatLayout,
            total_seats_available: bookableCount,
            price_per_seat_inr: body.price_per_seat_inr,
            pickup_drop_flexibility: body.pickup_drop_flexibility,
            notes: body.notes ?? null,
        }, body.seat_prices);
        (0, http_1.sendSuccess)(res, { trip, seats }, 'Passenger return trip published', 201);
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.get('/passenger/my', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const status = typeof req.query.status === 'string' ? req.query.status : undefined;
        const trips = await repository_1.repo.listPassengerTrips({ driverId: req.user.id, status });
        (0, http_1.sendSuccess)(res, trips);
    }
    catch (err) {
        next(err);
    }
});
// ── Passenger Smart Route Matching Search ────────────────
exports.tripRouter.get('/passenger/search', auth_1.optionalAuth, async (req, res, next) => {
    try {
        const pickupLat = Number(req.query.pickup_lat);
        const pickupLng = Number(req.query.pickup_lng);
        const dropLat = Number(req.query.drop_lat);
        const dropLng = Number(req.query.drop_lng);
        if ([pickupLat, pickupLng, dropLat, dropLng].some(Number.isNaN)) {
            throw new http_1.AppError(400, 'COORDINATES_REQUIRED', 'pickup_lat, pickup_lng, drop_lat, and drop_lng are required');
        }
        const passengers = Math.max(1, parseInt(String(req.query.passengers ?? '1'), 10) || 1);
        const vehicleCategory = typeof req.query.vehicle_category === 'string' && req.query.vehicle_category
            ? req.query.vehicle_category
            : undefined;
        const maxBudget = req.query.max_budget !== undefined && req.query.max_budget !== ''
            ? Number(req.query.max_budget)
            : undefined;
        const journeyDate = typeof req.query.journey_date === 'string' && req.query.journey_date
            ? req.query.journey_date
            : undefined;
        const setting = await repository_1.repo.getSetting('route_matching_config');
        const cfg = (setting?.value ?? {});
        const allTrips = await repository_1.repo.listPassengerTrips({ status: 'active' });
        const categories = await repository_1.repo.listVehicleCategories('passenger');
        const catById = new Map(categories.map(c => [c.id, c]));
        const filteredByCat = [];
        for (const trip of allTrips) {
            if (vehicleCategory) {
                const vehicle = await repository_1.repo.findVehicleById(trip.vehicle_id);
                const cat = vehicle ? catById.get(vehicle.category_id) : null;
                if (!cat || cat.code !== vehicleCategory)
                    continue;
            }
            filteredByCat.push(trip);
        }
        const matched = (0, routeMatchingService_1.matchPassengerTrips)(filteredByCat, {
            pickup: { lat: pickupLat, lng: pickupLng },
            drop: { lat: dropLat, lng: dropLng },
            pickupCity: typeof req.query.pickup_city === 'string' ? req.query.pickup_city : undefined,
            dropCity: typeof req.query.drop_city === 'string' ? req.query.drop_city : undefined,
            passengers,
            maxBudgetInr: maxBudget,
            journeyDate,
            maxDeviationKm: cfg.max_deviation_km ?? 20,
            minOverlapPct: cfg.min_overlap_pct ?? 5,
        });
        const matches = await Promise.all(matched.map(async ({ trip, matching }) => {
            const [driverUser, driverProfile, vehicle] = await Promise.all([
                repository_1.repo.findUserById(trip.driver_id),
                repository_1.repo.getDriverProfile(trip.driver_id),
                repository_1.repo.findVehicleById(trip.vehicle_id),
            ]);
            const cat = vehicle ? catById.get(vehicle.category_id) : null;
            return {
                trip,
                driver: {
                    id: trip.driver_id,
                    full_name: driverUser?.full_name ?? 'Driver',
                    avatar_url: driverUser?.avatar_url ?? null,
                    rating_avg: driverProfile?.rating_avg ?? 5.0,
                    total_trips: driverProfile?.total_trips ?? 0,
                },
                vehicle: vehicle
                    ? {
                        id: vehicle.id,
                        make_model: vehicle.make_model,
                        registration_number: vehicle.registration_number,
                        category_code: cat?.code ?? 'sedan_4',
                        rc_seat_layout: vehicle.rc_seat_layout,
                        vehicle_photos: vehicle.vehicle_photos,
                    }
                    : null,
                matching,
                available_seats_count: Math.max(0, trip.total_seats_available - trip.booked_seats_count),
                price_per_seat_inr: trip.price_per_seat_inr,
            };
        }));
        (0, http_1.sendSuccess)(res, { matches });
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.get('/passenger/:tripId', auth_1.optionalAuth, async (req, res, next) => {
    try {
        const trip = await repository_1.repo.findPassengerTripById(String(req.params.tripId));
        if (!trip)
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
        const [seats, driverUser, driverProfile, vehicle] = await Promise.all([
            repository_1.repo.listTripSeats(trip.id),
            repository_1.repo.findUserById(trip.driver_id),
            repository_1.repo.getDriverProfile(trip.driver_id),
            repository_1.repo.findVehicleById(trip.vehicle_id),
        ]);
        (0, http_1.sendSuccess)(res, {
            trip,
            seats,
            driver: {
                id: trip.driver_id,
                full_name: driverUser?.full_name ?? 'Driver',
                phone: driverUser?.phone ?? null,
                avatar_url: driverUser?.avatar_url ?? null,
                rating_avg: driverProfile?.rating_avg ?? 5.0,
                total_trips: driverProfile?.total_trips ?? 0,
            },
            vehicle,
        });
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.patch('/passenger/:tripId', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const trip = await repository_1.repo.findPassengerTripById(String(req.params.tripId));
        if (!trip || trip.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
        }
        const allowedPatch = {};
        if (req.body.status && ['active', 'paused', 'cancelled'].includes(req.body.status)) {
            allowedPatch.status = req.body.status;
        }
        if (req.body.departure_time)
            allowedPatch.departure_time = req.body.departure_time;
        if (req.body.price_per_seat_inr)
            allowedPatch.price_per_seat_inr = Number(req.body.price_per_seat_inr);
        if (req.body.notes !== undefined)
            allowedPatch.notes = req.body.notes;
        const updated = await repository_1.repo.updatePassengerTrip(trip.id, allowedPatch);
        if (allowedPatch.status === 'cancelled') {
            await repository_1.repo.stopTrackingForTrip(trip.id);
            wsServer_1.wsHub.broadcastTrackingStopped(trip.id, 'trip_cancelled');
        }
        (0, http_1.sendSuccess)(res, updated, 'Passenger trip updated');
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.post('/passenger/:tripId/start', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const trip = await repository_1.repo.findPassengerTripById(String(req.params.tripId));
        if (!trip || trip.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
        }
        const updated = await repository_1.repo.updatePassengerTrip(trip.id, {
            status: 'ongoing',
            live_tracking_enabled: true,
            started_at: new Date().toISOString(),
        });
        (0, http_1.sendSuccess)(res, { trip: updated, live_tracking_enabled: true }, 'Trip started');
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.post('/passenger/:tripId/complete', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const trip = await repository_1.repo.findPassengerTripById(String(req.params.tripId));
        if (!trip || trip.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
        }
        const updated = await repository_1.repo.updatePassengerTrip(trip.id, {
            status: 'completed',
            live_tracking_enabled: false,
            completed_at: new Date().toISOString(),
        });
        await repository_1.repo.stopTrackingForTrip(trip.id);
        wsServer_1.wsHub.broadcastTrackingStopped(trip.id, 'trip_completed');
        const bookings = await repository_1.repo.listBookings({ driverId: req.user.id });
        for (const b of bookings) {
            if (b.passenger_trip_id === trip.id && ['confirmed', 'ongoing'].includes(b.status)) {
                await repository_1.repo.updateBooking(b.id, { status: 'completed' });
                wsServer_1.wsHub.emitToUsers([b.customer_id, b.driver_id], 'booking:status_changed', {
                    booking_id: b.id,
                    booking_code: b.booking_code,
                    status: 'completed',
                });
            }
        }
        (0, http_1.sendSuccess)(res, { trip: updated, live_tracking_enabled: false }, 'Trip completed');
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.post('/passenger/:tripId/seats/lock', auth_1.authenticate, (0, auth_1.requireRole)('customer'), async (req, res, next) => {
    try {
        const seatCodes = Array.isArray(req.body?.seat_codes) ? req.body.seat_codes.map(String) : [];
        const setting = await repository_1.repo.getSetting('route_matching_config');
        const ttl = Number(setting?.value?.seat_lock_ttl_seconds ?? 300);
        const result = await repository_1.repo.lockTripSeats(String(req.params.tripId), req.user.id, seatCodes, ttl);
        wsServer_1.wsHub.broadcastAll('seat:updated', {
            trip_id: String(req.params.tripId),
            seat_codes: seatCodes,
            status: 'locked',
        });
        (0, http_1.sendSuccess)(res, result, 'Seats locked');
    }
    catch (err) {
        next(err);
    }
});
// ── Goods Trip Driver & Search Endpoints ─────────────────
const createGoodsTripSchema = zod_1.z.object({
    vehicle_id: zod_1.z.string().uuid(),
    trip_type: zod_1.z.enum(['empty_return', 'partially_loaded', 'normal']).default('empty_return'),
    origin_city: zod_1.z.string().min(2).max(100),
    origin_address: zod_1.z.string().min(2),
    origin_lat: zod_1.z.number().min(-90).max(90),
    origin_lng: zod_1.z.number().min(-180).max(180),
    destination_city: zod_1.z.string().min(2).max(100),
    destination_address: zod_1.z.string().min(2),
    destination_lat: zod_1.z.number().min(-90).max(90),
    destination_lng: zod_1.z.number().min(-180).max(180),
    intermediate_stops: zod_1.z.array(stopSchema).default([]),
    departure_time: zod_1.z.string().datetime(),
    max_capacity_kg: zod_1.z.number().positive().optional(),
    available_capacity_kg: zod_1.z.number().positive(),
    loading_dimensions_ft: zod_1.z
        .object({ length: zod_1.z.number().positive(), width: zod_1.z.number().positive(), height: zod_1.z.number().positive() })
        .optional(),
    price_per_km_inr: zod_1.z.number().positive(),
    expected_total_fare_inr: zod_1.z.number().positive().optional(),
    is_negotiable: zod_1.z.boolean().default(true),
    pickup_drop_flexibility: zod_1.z
        .enum(['exact_stops', 'corridor_stops', 'doorstep_minor_detour'])
        .default('corridor_stops'),
    notes: zod_1.z.string().max(1000).optional().nullable(),
});
exports.tripRouter.post('/goods', auth_1.authenticate, (0, auth_1.requireRole)('driver'), auth_1.requireVerifiedDriver, (0, validate_1.validateBody)(createGoodsTripSchema), async (req, res, next) => {
    try {
        const body = req.body;
        const vehicle = await repository_1.repo.findVehicleById(body.vehicle_id);
        if (!vehicle || vehicle.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
        }
        if (vehicle.vehicle_type !== 'goods') {
            throw new http_1.AppError(400, 'WRONG_VEHICLE_TYPE', 'Selected vehicle is not a goods carrier');
        }
        const maxCap = body.max_capacity_kg ?? vehicle.max_load_capacity_kg ?? body.available_capacity_kg;
        if (body.available_capacity_kg > maxCap) {
            throw new http_1.AppError(400, 'INVALID_CAPACITY', `Available capacity (${body.available_capacity_kg} kg) cannot exceed max capacity (${maxCap} kg)`);
        }
        const route = await maps_routes_1.googleMapsService.computeRoute({
            origin: { lat: body.origin_lat, lng: body.origin_lng },
            destination: { lat: body.destination_lat, lng: body.destination_lng },
            intermediates: body.intermediate_stops
                .slice()
                .sort((a, b) => a.order - b.order)
                .map(s => ({ lat: s.lat, lng: s.lng })),
        });
        const expectedTotal = body.expected_total_fare_inr ?? Number((route.distanceKm * body.price_per_km_inr).toFixed(2));
        const dims = body.loading_dimensions_ft ?? vehicle.loading_dimensions_ft ?? {
            length: 8,
            width: 5,
            height: 5,
        };
        const trip = await repository_1.repo.createGoodsTrip({
            driver_id: req.user.id,
            vehicle_id: vehicle.id,
            trip_type: body.trip_type,
            status: 'active',
            origin_city: body.origin_city,
            origin_address: body.origin_address,
            origin_lat: body.origin_lat,
            origin_lng: body.origin_lng,
            destination_city: body.destination_city,
            destination_address: body.destination_address,
            destination_lat: body.destination_lat,
            destination_lng: body.destination_lng,
            intermediate_stops: body.intermediate_stops,
            route_polyline: route.encodedPolyline,
            road_distance_km: route.distanceKm,
            estimated_duration_mins: route.durationMinutes,
            departure_time: body.departure_time,
            max_capacity_kg: maxCap,
            available_capacity_kg: body.available_capacity_kg,
            loading_dimensions_ft: dims,
            price_per_km_inr: body.price_per_km_inr,
            expected_total_fare_inr: expectedTotal,
            is_negotiable: body.is_negotiable,
            pickup_drop_flexibility: body.pickup_drop_flexibility,
            notes: body.notes ?? null,
        });
        (0, http_1.sendSuccess)(res, trip, 'Goods empty-return trip published', 201);
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.get('/goods/my', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const status = typeof req.query.status === 'string' ? req.query.status : undefined;
        const trips = await repository_1.repo.listGoodsTrips({ driverId: req.user.id, status });
        (0, http_1.sendSuccess)(res, trips);
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.get('/goods/search', auth_1.optionalAuth, async (req, res, next) => {
    try {
        const pickupLat = Number(req.query.pickup_lat);
        const pickupLng = Number(req.query.pickup_lng);
        const dropLat = Number(req.query.drop_lat);
        const dropLng = Number(req.query.drop_lng);
        if ([pickupLat, pickupLng, dropLat, dropLng].some(Number.isNaN)) {
            throw new http_1.AppError(400, 'COORDINATES_REQUIRED', 'pickup and drop coordinates are required');
        }
        const weightKg = req.query.weight_kg ? Number(req.query.weight_kg) : 0;
        const maxBudget = req.query.max_budget !== undefined && req.query.max_budget !== ''
            ? Number(req.query.max_budget)
            : undefined;
        const vehicleCategory = typeof req.query.vehicle_category === 'string' && req.query.vehicle_category
            ? req.query.vehicle_category
            : undefined;
        const journeyDate = typeof req.query.journey_date === 'string' && req.query.journey_date
            ? req.query.journey_date
            : undefined;
        const setting = await repository_1.repo.getSetting('route_matching_config');
        const cfg = (setting?.value ?? {});
        const allTrips = await repository_1.repo.listGoodsTrips({ status: 'active' });
        const categories = await repository_1.repo.listVehicleCategories('goods');
        const catById = new Map(categories.map(c => [c.id, c]));
        const filteredByCat = [];
        for (const trip of allTrips) {
            if (vehicleCategory) {
                const vehicle = await repository_1.repo.findVehicleById(trip.vehicle_id);
                const cat = vehicle ? catById.get(vehicle.category_id) : null;
                if (!cat || cat.code !== vehicleCategory)
                    continue;
            }
            filteredByCat.push(trip);
        }
        const matched = (0, routeMatchingService_1.matchGoodsTrips)(filteredByCat, {
            pickup: { lat: pickupLat, lng: pickupLng },
            drop: { lat: dropLat, lng: dropLng },
            weightKg,
            maxBudgetInr: maxBudget,
            journeyDate,
            maxDeviationKm: cfg.max_deviation_km ?? 20,
            minOverlapPct: cfg.min_overlap_pct ?? 5,
        });
        const matches = await Promise.all(matched.map(async ({ trip, matching, estimatedPriceInr }) => {
            const [driverUser, driverProfile, vehicle] = await Promise.all([
                repository_1.repo.findUserById(trip.driver_id),
                repository_1.repo.getDriverProfile(trip.driver_id),
                repository_1.repo.findVehicleById(trip.vehicle_id),
            ]);
            const cat = vehicle ? catById.get(vehicle.category_id) : null;
            return {
                trip,
                driver: {
                    id: trip.driver_id,
                    full_name: driverUser?.full_name ?? 'Driver',
                    rating_avg: driverProfile?.rating_avg ?? 5.0,
                    total_trips: driverProfile?.total_trips ?? 0,
                },
                vehicle: vehicle
                    ? {
                        id: vehicle.id,
                        make_model: vehicle.make_model,
                        registration_number: vehicle.registration_number,
                        category_code: cat?.code ?? 'bolero_pickup',
                        category_name_en: cat?.name_en ?? 'Goods Carrier',
                        vehicle_photos: vehicle.vehicle_photos,
                    }
                    : null,
                matching,
                estimated_price_inr: estimatedPriceInr,
            };
        }));
        (0, http_1.sendSuccess)(res, { matches });
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.get('/goods/:tripId', auth_1.optionalAuth, async (req, res, next) => {
    try {
        const trip = await repository_1.repo.findGoodsTripById(String(req.params.tripId));
        if (!trip)
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');
        const [driverUser, driverProfile, vehicle] = await Promise.all([
            repository_1.repo.findUserById(trip.driver_id),
            repository_1.repo.getDriverProfile(trip.driver_id),
            repository_1.repo.findVehicleById(trip.vehicle_id),
        ]);
        (0, http_1.sendSuccess)(res, {
            trip,
            driver: {
                id: trip.driver_id,
                full_name: driverUser?.full_name ?? 'Driver',
                phone: driverUser?.phone ?? null,
                rating_avg: driverProfile?.rating_avg ?? 5.0,
                total_trips: driverProfile?.total_trips ?? 0,
            },
            vehicle,
        });
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.patch('/goods/:tripId', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const trip = await repository_1.repo.findGoodsTripById(String(req.params.tripId));
        if (!trip || trip.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');
        }
        const patch = {};
        if (req.body.status && ['active', 'paused', 'cancelled'].includes(req.body.status)) {
            patch.status = req.body.status;
        }
        if (req.body.available_capacity_kg !== undefined) {
            const cap = Number(req.body.available_capacity_kg);
            if (cap < 0 || cap > trip.max_capacity_kg) {
                throw new http_1.AppError(400, 'INVALID_CAPACITY', 'Available capacity out of range');
            }
            patch.available_capacity_kg = cap;
        }
        if (req.body.price_per_km_inr !== undefined)
            patch.price_per_km_inr = Number(req.body.price_per_km_inr);
        if (req.body.expected_total_fare_inr !== undefined) {
            patch.expected_total_fare_inr = Number(req.body.expected_total_fare_inr);
        }
        if (req.body.is_negotiable !== undefined)
            patch.is_negotiable = Boolean(req.body.is_negotiable);
        if (req.body.notes !== undefined)
            patch.notes = req.body.notes;
        const updated = await repository_1.repo.updateGoodsTrip(trip.id, patch);
        if (patch.status === 'cancelled') {
            await repository_1.repo.stopTrackingForTrip(trip.id);
            wsServer_1.wsHub.broadcastTrackingStopped(trip.id, 'trip_cancelled');
        }
        (0, http_1.sendSuccess)(res, updated, 'Goods trip updated');
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.post('/goods/:tripId/start', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const trip = await repository_1.repo.findGoodsTripById(String(req.params.tripId));
        if (!trip || trip.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');
        }
        const updated = await repository_1.repo.updateGoodsTrip(trip.id, {
            status: 'ongoing',
            live_tracking_enabled: true,
            started_at: new Date().toISOString(),
        });
        (0, http_1.sendSuccess)(res, { trip: updated, live_tracking_enabled: true }, 'Goods trip started');
    }
    catch (err) {
        next(err);
    }
});
exports.tripRouter.post('/goods/:tripId/complete', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const trip = await repository_1.repo.findGoodsTripById(String(req.params.tripId));
        if (!trip || trip.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');
        }
        const updated = await repository_1.repo.updateGoodsTrip(trip.id, {
            status: 'completed',
            live_tracking_enabled: false,
            completed_at: new Date().toISOString(),
        });
        await repository_1.repo.stopTrackingForTrip(trip.id);
        wsServer_1.wsHub.broadcastTrackingStopped(trip.id, 'trip_completed');
        const bookings = await repository_1.repo.listBookings({ driverId: req.user.id });
        for (const b of bookings) {
            if (b.goods_trip_id === trip.id && ['confirmed', 'ongoing'].includes(b.status)) {
                await repository_1.repo.updateBooking(b.id, { status: 'completed' });
                wsServer_1.wsHub.emitToUsers([b.customer_id, b.driver_id], 'booking:status_changed', {
                    booking_id: b.id,
                    booking_code: b.booking_code,
                    status: 'completed',
                });
            }
        }
        (0, http_1.sendSuccess)(res, { trip: updated, live_tracking_enabled: false }, 'Goods trip completed');
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=trip.routes.js.map