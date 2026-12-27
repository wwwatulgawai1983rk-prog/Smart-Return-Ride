import { Router } from 'express';
import { z } from 'zod';
import { AppError, sendSuccess } from '../../common/http';
import { repo } from '../../db/repository';
import {
  authenticate,
  optionalAuth,
  requireRole,
  requireVerifiedDriver,
} from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { wsHub } from '../../ws/wsServer';
import { googleMapsService } from '../maps/maps.routes';
import {
  matchGoodsTrips,
  matchPassengerTrips,
} from '../route-matching/routeMatchingService';

export const tripRouter = Router();

const stopSchema = z.object({
  order: z.number().int().min(1),
  city: z.string().min(2).max(100),
  address: z.string().min(2),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  eta_offset_mins: z.number().int().min(0).default(0),
});

const createPassengerTripSchema = z.object({
  vehicle_id: z.string().uuid(),
  trip_type: z.enum(['empty_return', 'partially_loaded', 'normal']).default('empty_return'),
  origin_city: z.string().min(2).max(100),
  origin_address: z.string().min(2),
  origin_lat: z.number().min(-90).max(90),
  origin_lng: z.number().min(-180).max(180),
  destination_city: z.string().min(2).max(100),
  destination_address: z.string().min(2),
  destination_lat: z.number().min(-90).max(90),
  destination_lng: z.number().min(-180).max(180),
  intermediate_stops: z.array(stopSchema).default([]),
  departure_time: z.string().datetime(),
  price_per_seat_inr: z.number().positive(),
  seat_prices: z.record(z.string(), z.number().positive()).optional(),
  pickup_drop_flexibility: z
    .enum(['exact_stops', 'corridor_stops', 'doorstep_minor_detour'])
    .default('corridor_stops'),
  notes: z.string().max(1000).optional().nullable(),
});

// ── Passenger Trip Driver Endpoints ──────────────────────
tripRouter.post(
  '/passenger',
  authenticate,
  requireRole('driver'),
  requireVerifiedDriver,
  validateBody(createPassengerTripSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof createPassengerTripSchema>;
      const vehicle = await repo.findVehicleById(body.vehicle_id);
      if (!vehicle || vehicle.driver_id !== req.user!.id) {
        throw new AppError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
      }
      if (vehicle.vehicle_type !== 'passenger') {
        throw new AppError(400, 'WRONG_VEHICLE_TYPE', 'Selected vehicle is not a passenger vehicle');
      }

      const category = await repo.findVehicleCategoryById(vehicle.category_id);
      const seatLayout = vehicle.rc_seat_layout ?? category?.default_seat_layout;
      if (!seatLayout) {
        throw new AppError(400, 'SEAT_LAYOUT_MISSING', 'Vehicle RC seat layout is missing');
      }

      const route = await googleMapsService.computeRoute({
        origin: { lat: body.origin_lat, lng: body.origin_lng },
        destination: { lat: body.destination_lat, lng: body.destination_lng },
        intermediates: body.intermediate_stops
          .slice()
          .sort((a, b) => a.order - b.order)
          .map(s => ({ lat: s.lat, lng: s.lng })),
      });

      const bookableCount = seatLayout.seats.filter(s => s.bookable).length;
      const { trip, seats } = await repo.createPassengerTrip(
        {
          driver_id: req.user!.id,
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
        },
        body.seat_prices
      );

      sendSuccess(res, { trip, seats }, 'Passenger return trip published', 201);
    } catch (err) {
      next(err);
    }
  }
);

tripRouter.get('/passenger/my', authenticate, requireRole('driver'), async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const trips = await repo.listPassengerTrips({ driverId: req.user!.id, status });
    sendSuccess(res, trips);
  } catch (err) {
    next(err);
  }
});

// ── Passenger Smart Route Matching Search ────────────────
tripRouter.get('/passenger/search', optionalAuth, async (req, res, next) => {
  try {
    const pickupLat = Number(req.query.pickup_lat);
    const pickupLng = Number(req.query.pickup_lng);
    const dropLat = Number(req.query.drop_lat);
    const dropLng = Number(req.query.drop_lng);

    if ([pickupLat, pickupLng, dropLat, dropLng].some(Number.isNaN)) {
      throw new AppError(
        400,
        'COORDINATES_REQUIRED',
        'pickup_lat, pickup_lng, drop_lat, and drop_lng are required'
      );
    }

    const passengers = Math.max(1, parseInt(String(req.query.passengers ?? '1'), 10) || 1);
    const vehicleCategory =
      typeof req.query.vehicle_category === 'string' && req.query.vehicle_category
        ? req.query.vehicle_category
        : undefined;
    const maxBudget =
      req.query.max_budget !== undefined && req.query.max_budget !== ''
        ? Number(req.query.max_budget)
        : undefined;
    const journeyDate =
      typeof req.query.journey_date === 'string' && req.query.journey_date
        ? req.query.journey_date
        : undefined;

    const setting = await repo.getSetting('route_matching_config');
    const cfg = (setting?.value ?? {}) as { max_deviation_km?: number; min_overlap_pct?: number };

    const allTrips = await repo.listPassengerTrips({ status: 'active' });
    const categories = await repo.listVehicleCategories('passenger');
    const catById = new Map(categories.map(c => [c.id, c]));

    const filteredByCat: typeof allTrips = [];
    for (const trip of allTrips) {
      if (vehicleCategory) {
        const vehicle = await repo.findVehicleById(trip.vehicle_id);
        const cat = vehicle ? catById.get(vehicle.category_id) : null;
        if (!cat || cat.code !== vehicleCategory) continue;
      }
      filteredByCat.push(trip);
    }

    const matched = matchPassengerTrips(filteredByCat, {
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

    const matches = await Promise.all(
      matched.map(async ({ trip, matching }) => {
        const [driverUser, driverProfile, vehicle] = await Promise.all([
          repo.findUserById(trip.driver_id),
          repo.getDriverProfile(trip.driver_id),
          repo.findVehicleById(trip.vehicle_id),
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
      })
    );

    sendSuccess(res, { matches });
  } catch (err) {
    next(err);
  }
});

tripRouter.get('/passenger/:tripId', optionalAuth, async (req, res, next) => {
  try {
    const trip = await repo.findPassengerTripById(String(req.params.tripId));
    if (!trip) throw new AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
    const [seats, driverUser, driverProfile, vehicle] = await Promise.all([
      repo.listTripSeats(trip.id),
      repo.findUserById(trip.driver_id),
      repo.getDriverProfile(trip.driver_id),
      repo.findVehicleById(trip.vehicle_id),
    ]);
    sendSuccess(res, {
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
  } catch (err) {
    next(err);
  }
});

tripRouter.patch(
  '/passenger/:tripId',
  authenticate,
  requireRole('driver'),
  async (req, res, next) => {
    try {
      const trip = await repo.findPassengerTripById(String(req.params.tripId));
      if (!trip || trip.driver_id !== req.user!.id) {
        throw new AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
      }
      const allowedPatch: Partial<typeof trip> = {};
      if (req.body.status && ['active', 'paused', 'cancelled'].includes(req.body.status)) {
        allowedPatch.status = req.body.status;
      }
      if (req.body.departure_time) allowedPatch.departure_time = req.body.departure_time;
      if (req.body.price_per_seat_inr) allowedPatch.price_per_seat_inr = Number(req.body.price_per_seat_inr);
      if (req.body.notes !== undefined) allowedPatch.notes = req.body.notes;

      const updated = await repo.updatePassengerTrip(trip.id, allowedPatch);
      if (allowedPatch.status === 'cancelled') {
        await repo.stopTrackingForTrip(trip.id);
        wsHub.broadcastTrackingStopped(trip.id, 'trip_cancelled');
      }
      sendSuccess(res, updated, 'Passenger trip updated');
    } catch (err) {
      next(err);
    }
  }
);

tripRouter.post(
  '/passenger/:tripId/start',
  authenticate,
  requireRole('driver'),
  async (req, res, next) => {
    try {
      const trip = await repo.findPassengerTripById(String(req.params.tripId));
      if (!trip || trip.driver_id !== req.user!.id) {
        throw new AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
      }
      const updated = await repo.updatePassengerTrip(trip.id, {
        status: 'ongoing',
        live_tracking_enabled: true,
        started_at: new Date().toISOString(),
      });
      sendSuccess(res, { trip: updated, live_tracking_enabled: true }, 'Trip started');
    } catch (err) {
      next(err);
    }
  }
);

tripRouter.post(
  '/passenger/:tripId/complete',
  authenticate,
  requireRole('driver'),
  async (req, res, next) => {
    try {
      const trip = await repo.findPassengerTripById(String(req.params.tripId));
      if (!trip || trip.driver_id !== req.user!.id) {
        throw new AppError(404, 'TRIP_NOT_FOUND', 'Passenger trip not found');
      }
      const updated = await repo.updatePassengerTrip(trip.id, {
        status: 'completed',
        live_tracking_enabled: false,
        completed_at: new Date().toISOString(),
      });
      await repo.stopTrackingForTrip(trip.id);
      wsHub.broadcastTrackingStopped(trip.id, 'trip_completed');

      const bookings = await repo.listBookings({ driverId: req.user!.id });
      for (const b of bookings) {
        if (b.passenger_trip_id === trip.id && ['confirmed', 'ongoing'].includes(b.status)) {
          await repo.updateBooking(b.id, { status: 'completed' });
          wsHub.emitToUsers([b.customer_id, b.driver_id], 'booking:status_changed', {
            booking_id: b.id,
            booking_code: b.booking_code,
            status: 'completed',
          });
        }
      }
      sendSuccess(res, { trip: updated, live_tracking_enabled: false }, 'Trip completed');
    } catch (err) {
      next(err);
    }
  }
);

tripRouter.post(
  '/passenger/:tripId/seats/lock',
  authenticate,
  requireRole('customer'),
  async (req, res, next) => {
    try {
      const seatCodes = Array.isArray(req.body?.seat_codes) ? req.body.seat_codes.map(String) : [];
      const setting = await repo.getSetting('route_matching_config');
      const ttl = Number((setting?.value as { seat_lock_ttl_seconds?: number })?.seat_lock_ttl_seconds ?? 300);
      const result = await repo.lockTripSeats(String(req.params.tripId), req.user!.id, seatCodes, ttl);
      wsHub.broadcastAll('seat:updated', {
        trip_id: String(req.params.tripId),
        seat_codes: seatCodes,
        status: 'locked',
      });
      sendSuccess(res, result, 'Seats locked');
    } catch (err) {
      next(err);
    }
  }
);

// ── Goods Trip Driver & Search Endpoints ─────────────────
const createGoodsTripSchema = z.object({
  vehicle_id: z.string().uuid(),
  trip_type: z.enum(['empty_return', 'partially_loaded', 'normal']).default('empty_return'),
  origin_city: z.string().min(2).max(100),
  origin_address: z.string().min(2),
  origin_lat: z.number().min(-90).max(90),
  origin_lng: z.number().min(-180).max(180),
  destination_city: z.string().min(2).max(100),
  destination_address: z.string().min(2),
  destination_lat: z.number().min(-90).max(90),
  destination_lng: z.number().min(-180).max(180),
  intermediate_stops: z.array(stopSchema).default([]),
  departure_time: z.string().datetime(),
  max_capacity_kg: z.number().positive().optional(),
  available_capacity_kg: z.number().positive(),
  loading_dimensions_ft: z
    .object({ length: z.number().positive(), width: z.number().positive(), height: z.number().positive() })
    .optional(),
  price_per_km_inr: z.number().positive(),
  expected_total_fare_inr: z.number().positive().optional(),
  is_negotiable: z.boolean().default(true),
  pickup_drop_flexibility: z
    .enum(['exact_stops', 'corridor_stops', 'doorstep_minor_detour'])
    .default('corridor_stops'),
  notes: z.string().max(1000).optional().nullable(),
});

tripRouter.post(
  '/goods',
  authenticate,
  requireRole('driver'),
  requireVerifiedDriver,
  validateBody(createGoodsTripSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof createGoodsTripSchema>;
      const vehicle = await repo.findVehicleById(body.vehicle_id);
      if (!vehicle || vehicle.driver_id !== req.user!.id) {
        throw new AppError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
      }
      if (vehicle.vehicle_type !== 'goods') {
        throw new AppError(400, 'WRONG_VEHICLE_TYPE', 'Selected vehicle is not a goods carrier');
      }

      const maxCap = body.max_capacity_kg ?? vehicle.max_load_capacity_kg ?? body.available_capacity_kg;
      if (body.available_capacity_kg > maxCap) {
        throw new AppError(
          400,
          'INVALID_CAPACITY',
          `Available capacity (${body.available_capacity_kg} kg) cannot exceed max capacity (${maxCap} kg)`
        );
      }

      const route = await googleMapsService.computeRoute({
        origin: { lat: body.origin_lat, lng: body.origin_lng },
        destination: { lat: body.destination_lat, lng: body.destination_lng },
        intermediates: body.intermediate_stops
          .slice()
          .sort((a, b) => a.order - b.order)
          .map(s => ({ lat: s.lat, lng: s.lng })),
      });

      const expectedTotal =
        body.expected_total_fare_inr ?? Number((route.distanceKm * body.price_per_km_inr).toFixed(2));
      const dims = body.loading_dimensions_ft ?? vehicle.loading_dimensions_ft ?? {
        length: 8,
        width: 5,
        height: 5,
      };

      const trip = await repo.createGoodsTrip({
        driver_id: req.user!.id,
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

      sendSuccess(res, trip, 'Goods empty-return trip published', 201);
    } catch (err) {
      next(err);
    }
  }
);

tripRouter.get('/goods/my', authenticate, requireRole('driver'), async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const trips = await repo.listGoodsTrips({ driverId: req.user!.id, status });
    sendSuccess(res, trips);
  } catch (err) {
    next(err);
  }
});

tripRouter.get('/goods/search', optionalAuth, async (req, res, next) => {
  try {
    const pickupLat = Number(req.query.pickup_lat);
    const pickupLng = Number(req.query.pickup_lng);
    const dropLat = Number(req.query.drop_lat);
    const dropLng = Number(req.query.drop_lng);
    if ([pickupLat, pickupLng, dropLat, dropLng].some(Number.isNaN)) {
      throw new AppError(400, 'COORDINATES_REQUIRED', 'pickup and drop coordinates are required');
    }

    const weightKg = req.query.weight_kg ? Number(req.query.weight_kg) : 0;
    const maxBudget =
      req.query.max_budget !== undefined && req.query.max_budget !== ''
        ? Number(req.query.max_budget)
        : undefined;
    const vehicleCategory =
      typeof req.query.vehicle_category === 'string' && req.query.vehicle_category
        ? req.query.vehicle_category
        : undefined;
    const journeyDate =
      typeof req.query.journey_date === 'string' && req.query.journey_date
        ? req.query.journey_date
        : undefined;

    const setting = await repo.getSetting('route_matching_config');
    const cfg = (setting?.value ?? {}) as { max_deviation_km?: number; min_overlap_pct?: number };

    const allTrips = await repo.listGoodsTrips({ status: 'active' });
    const categories = await repo.listVehicleCategories('goods');
    const catById = new Map(categories.map(c => [c.id, c]));

    const filteredByCat: typeof allTrips = [];
    for (const trip of allTrips) {
      if (vehicleCategory) {
        const vehicle = await repo.findVehicleById(trip.vehicle_id);
        const cat = vehicle ? catById.get(vehicle.category_id) : null;
        if (!cat || cat.code !== vehicleCategory) continue;
      }
      filteredByCat.push(trip);
    }

    const matched = matchGoodsTrips(filteredByCat, {
      pickup: { lat: pickupLat, lng: pickupLng },
      drop: { lat: dropLat, lng: dropLng },
      weightKg,
      maxBudgetInr: maxBudget,
      journeyDate,
      maxDeviationKm: cfg.max_deviation_km ?? 20,
      minOverlapPct: cfg.min_overlap_pct ?? 5,
    });

    const matches = await Promise.all(
      matched.map(async ({ trip, matching, estimatedPriceInr }) => {
        const [driverUser, driverProfile, vehicle] = await Promise.all([
          repo.findUserById(trip.driver_id),
          repo.getDriverProfile(trip.driver_id),
          repo.findVehicleById(trip.vehicle_id),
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
      })
    );

    sendSuccess(res, { matches });
  } catch (err) {
    next(err);
  }
});

tripRouter.get('/goods/:tripId', optionalAuth, async (req, res, next) => {
  try {
    const trip = await repo.findGoodsTripById(String(req.params.tripId));
    if (!trip) throw new AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');
    const [driverUser, driverProfile, vehicle] = await Promise.all([
      repo.findUserById(trip.driver_id),
      repo.getDriverProfile(trip.driver_id),
      repo.findVehicleById(trip.vehicle_id),
    ]);
    sendSuccess(res, {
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
  } catch (err) {
    next(err);
  }
});

tripRouter.patch('/goods/:tripId', authenticate, requireRole('driver'), async (req, res, next) => {
  try {
    const trip = await repo.findGoodsTripById(String(req.params.tripId));
    if (!trip || trip.driver_id !== req.user!.id) {
      throw new AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');
    }
    const patch: Partial<typeof trip> = {};
    if (req.body.status && ['active', 'paused', 'cancelled'].includes(req.body.status)) {
      patch.status = req.body.status;
    }
    if (req.body.available_capacity_kg !== undefined) {
      const cap = Number(req.body.available_capacity_kg);
      if (cap < 0 || cap > trip.max_capacity_kg) {
        throw new AppError(400, 'INVALID_CAPACITY', 'Available capacity out of range');
      }
      patch.available_capacity_kg = cap;
    }
    if (req.body.price_per_km_inr !== undefined) patch.price_per_km_inr = Number(req.body.price_per_km_inr);
    if (req.body.expected_total_fare_inr !== undefined) {
      patch.expected_total_fare_inr = Number(req.body.expected_total_fare_inr);
    }
    if (req.body.is_negotiable !== undefined) patch.is_negotiable = Boolean(req.body.is_negotiable);
    if (req.body.notes !== undefined) patch.notes = req.body.notes;

    const updated = await repo.updateGoodsTrip(trip.id, patch);
    if (patch.status === 'cancelled') {
      await repo.stopTrackingForTrip(trip.id);
      wsHub.broadcastTrackingStopped(trip.id, 'trip_cancelled');
    }
    sendSuccess(res, updated, 'Goods trip updated');
  } catch (err) {
    next(err);
  }
});

tripRouter.post('/goods/:tripId/start', authenticate, requireRole('driver'), async (req, res, next) => {
  try {
    const trip = await repo.findGoodsTripById(String(req.params.tripId));
    if (!trip || trip.driver_id !== req.user!.id) {
      throw new AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');
    }
    const updated = await repo.updateGoodsTrip(trip.id, {
      status: 'ongoing',
      live_tracking_enabled: true,
      started_at: new Date().toISOString(),
    });
    sendSuccess(res, { trip: updated, live_tracking_enabled: true }, 'Goods trip started');
  } catch (err) {
    next(err);
  }
});

tripRouter.post('/goods/:tripId/complete', authenticate, requireRole('driver'), async (req, res, next) => {
  try {
    const trip = await repo.findGoodsTripById(String(req.params.tripId));
    if (!trip || trip.driver_id !== req.user!.id) {
      throw new AppError(404, 'TRIP_NOT_FOUND', 'Goods trip not found');
    }
    const updated = await repo.updateGoodsTrip(trip.id, {
      status: 'completed',
      live_tracking_enabled: false,
      completed_at: new Date().toISOString(),
    });
    await repo.stopTrackingForTrip(trip.id);
    wsHub.broadcastTrackingStopped(trip.id, 'trip_completed');

    const bookings = await repo.listBookings({ driverId: req.user!.id });
    for (const b of bookings) {
      if (b.goods_trip_id === trip.id && ['confirmed', 'ongoing'].includes(b.status)) {
        await repo.updateBooking(b.id, { status: 'completed' });
        wsHub.emitToUsers([b.customer_id, b.driver_id], 'booking:status_changed', {
          booking_id: b.id,
          booking_code: b.booking_code,
          status: 'completed',
        });
      }
    }
    sendSuccess(res, { trip: updated, live_tracking_enabled: false }, 'Goods trip completed');
  } catch (err) {
    next(err);
  }
});
