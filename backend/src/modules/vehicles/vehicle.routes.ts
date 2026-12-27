import { Router } from 'express';
import { z } from 'zod';
import { AppError, sendSuccess } from '../../common/http';
import { repo } from '../../db/repository';
import { authenticate, optionalAuth, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

export const vehicleRouter = Router();

vehicleRouter.get('/categories', optionalAuth, async (req, res, next) => {
  try {
    const typeParam = req.query.type;
    const type =
      typeParam === 'passenger' || typeParam === 'goods' ? typeParam : undefined;
    const categories = await repo.listVehicleCategories(type);
    sendSuccess(res, categories);
  } catch (err) {
    next(err);
  }
});

vehicleRouter.get('/my', authenticate, requireRole('driver'), async (req, res, next) => {
  try {
    const vehicles = await repo.listDriverVehicles(req.user!.id);
    sendSuccess(res, vehicles);
  } catch (err) {
    next(err);
  }
});

const seatSlotSchema = z.object({
  code: z.string().min(1).max(16),
  label: z.string().min(1).max(40),
  row: z.number().int().min(0),
  col: z.number().int().min(0),
  type: z.enum(['driver', 'window', 'middle', 'aisle', 'front']),
  bookable: z.boolean(),
});

const rcSeatLayoutSchema = z.object({
  layout_name: z.string().min(2).max(100),
  rows: z.number().int().min(1).max(10),
  cols: z.number().int().min(1).max(6),
  seats: z.array(seatSlotSchema).min(2),
});

const createVehicleSchema = z.object({
  category_id: z.string().uuid(),
  registration_number: z.string().min(4).max(30),
  make_model: z.string().min(2).max(120),
  vehicle_type: z.enum(['passenger', 'goods']),
  rc_document_url: z.string().min(5).optional().nullable(),
  insurance_document_url: z.string().min(5).optional().nullable(),
  permit_fitness_url: z.string().min(5).optional().nullable(),
  vehicle_photos: z.array(z.string()).default([]),
  rc_seat_layout: rcSeatLayoutSchema.optional().nullable(),
  total_passenger_seats: z.number().int().min(1).max(60).optional().nullable(),
  max_load_capacity_kg: z.number().positive().max(100000).optional().nullable(),
  loading_dimensions_ft: z
    .object({
      length: z.number().positive(),
      width: z.number().positive(),
      height: z.number().positive(),
    })
    .optional()
    .nullable(),
});

vehicleRouter.post(
  '/',
  authenticate,
  requireRole('driver'),
  validateBody(createVehicleSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof createVehicleSchema>;
      const category = await repo.findVehicleCategoryById(body.category_id);
      if (!category) {
        throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Vehicle category not found');
      }
      if (category.category_type !== body.vehicle_type) {
        throw new AppError(
          400,
          'CATEGORY_TYPE_MISMATCH',
          `Category '${category.code}' is for '${category.category_type}' vehicles`
        );
      }

      let rcSeatLayout = body.rc_seat_layout ?? null;
      let totalPassengerSeats = body.total_passenger_seats ?? null;

      if (body.vehicle_type === 'passenger') {
        rcSeatLayout = rcSeatLayout ?? category.default_seat_layout;
        if (!rcSeatLayout) {
          throw new AppError(400, 'RC_SEAT_LAYOUT_REQUIRED', 'Passenger vehicles require an RC seat layout');
        }
        const bookableCount = rcSeatLayout.seats.filter(s => s.bookable).length;
        totalPassengerSeats = totalPassengerSeats ?? bookableCount;
      }

      const maxLoadKg =
        body.vehicle_type === 'goods'
          ? (body.max_load_capacity_kg ?? category.default_capacity_kg)
          : null;
      const dims =
        body.vehicle_type === 'goods'
          ? (body.loading_dimensions_ft ?? category.default_dimensions_ft)
          : null;

      const vehicle = await repo.createVehicle({
        driver_id: req.user!.id,
        category_id: category.id,
        registration_number: body.registration_number,
        make_model: body.make_model,
        vehicle_type: body.vehicle_type,
        rc_document_url: body.rc_document_url ?? null,
        insurance_document_url: body.insurance_document_url ?? null,
        permit_fitness_url: body.permit_fitness_url ?? null,
        vehicle_photos: body.vehicle_photos ?? [],
        rc_seat_layout: rcSeatLayout,
        total_passenger_seats: totalPassengerSeats,
        max_load_capacity_kg: maxLoadKg,
        loading_dimensions_ft: dims,
      });

      sendSuccess(res, vehicle, 'Vehicle registered and pending admin verification', 201);
    } catch (err) {
      next(err);
    }
  }
);

vehicleRouter.patch(
  '/:vehicleId',
  authenticate,
  requireRole('driver'),
  async (req, res, next) => {
    try {
      const existing = await repo.findVehicleById(String(req.params.vehicleId));
      if (!existing || existing.driver_id !== req.user!.id) {
        throw new AppError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
      }
      const patch = req.body as Record<string, unknown>;
      const allowed: Record<string, unknown> = {};
      for (const key of [
        'make_model',
        'rc_document_url',
        'insurance_document_url',
        'permit_fitness_url',
        'vehicle_photos',
        'rc_seat_layout',
        'total_passenger_seats',
        'max_load_capacity_kg',
        'loading_dimensions_ft',
      ]) {
        if (patch[key] !== undefined) allowed[key] = patch[key];
      }
      const updated = await repo.updateVehicle(existing.id, allowed);
      sendSuccess(res, updated, 'Vehicle updated');
    } catch (err) {
      next(err);
    }
  }
);
