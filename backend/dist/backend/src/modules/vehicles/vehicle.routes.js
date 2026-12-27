"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.vehicleRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../common/http");
const repository_1 = require("../../db/repository");
const auth_1 = require("../../middleware/auth");
const validate_1 = require("../../middleware/validate");
exports.vehicleRouter = (0, express_1.Router)();
exports.vehicleRouter.get('/categories', auth_1.optionalAuth, async (req, res, next) => {
    try {
        const typeParam = req.query.type;
        const type = typeParam === 'passenger' || typeParam === 'goods' ? typeParam : undefined;
        const categories = await repository_1.repo.listVehicleCategories(type);
        (0, http_1.sendSuccess)(res, categories);
    }
    catch (err) {
        next(err);
    }
});
exports.vehicleRouter.get('/my', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const vehicles = await repository_1.repo.listDriverVehicles(req.user.id);
        (0, http_1.sendSuccess)(res, vehicles);
    }
    catch (err) {
        next(err);
    }
});
const seatSlotSchema = zod_1.z.object({
    code: zod_1.z.string().min(1).max(16),
    label: zod_1.z.string().min(1).max(40),
    row: zod_1.z.number().int().min(0),
    col: zod_1.z.number().int().min(0),
    type: zod_1.z.enum(['driver', 'window', 'middle', 'aisle', 'front']),
    bookable: zod_1.z.boolean(),
});
const rcSeatLayoutSchema = zod_1.z.object({
    layout_name: zod_1.z.string().min(2).max(100),
    rows: zod_1.z.number().int().min(1).max(10),
    cols: zod_1.z.number().int().min(1).max(6),
    seats: zod_1.z.array(seatSlotSchema).min(2),
});
const createVehicleSchema = zod_1.z.object({
    category_id: zod_1.z.string().uuid(),
    registration_number: zod_1.z.string().min(4).max(30),
    make_model: zod_1.z.string().min(2).max(120),
    vehicle_type: zod_1.z.enum(['passenger', 'goods']),
    rc_document_url: zod_1.z.string().min(5).optional().nullable(),
    insurance_document_url: zod_1.z.string().min(5).optional().nullable(),
    permit_fitness_url: zod_1.z.string().min(5).optional().nullable(),
    vehicle_photos: zod_1.z.array(zod_1.z.string()).default([]),
    rc_seat_layout: rcSeatLayoutSchema.optional().nullable(),
    total_passenger_seats: zod_1.z.number().int().min(1).max(60).optional().nullable(),
    max_load_capacity_kg: zod_1.z.number().positive().max(100000).optional().nullable(),
    loading_dimensions_ft: zod_1.z
        .object({
        length: zod_1.z.number().positive(),
        width: zod_1.z.number().positive(),
        height: zod_1.z.number().positive(),
    })
        .optional()
        .nullable(),
});
exports.vehicleRouter.post('/', auth_1.authenticate, (0, auth_1.requireRole)('driver'), (0, validate_1.validateBody)(createVehicleSchema), async (req, res, next) => {
    try {
        const body = req.body;
        const category = await repository_1.repo.findVehicleCategoryById(body.category_id);
        if (!category) {
            throw new http_1.AppError(404, 'CATEGORY_NOT_FOUND', 'Vehicle category not found');
        }
        if (category.category_type !== body.vehicle_type) {
            throw new http_1.AppError(400, 'CATEGORY_TYPE_MISMATCH', `Category '${category.code}' is for '${category.category_type}' vehicles`);
        }
        let rcSeatLayout = body.rc_seat_layout ?? null;
        let totalPassengerSeats = body.total_passenger_seats ?? null;
        if (body.vehicle_type === 'passenger') {
            rcSeatLayout = rcSeatLayout ?? category.default_seat_layout;
            if (!rcSeatLayout) {
                throw new http_1.AppError(400, 'RC_SEAT_LAYOUT_REQUIRED', 'Passenger vehicles require an RC seat layout');
            }
            const bookableCount = rcSeatLayout.seats.filter(s => s.bookable).length;
            totalPassengerSeats = totalPassengerSeats ?? bookableCount;
        }
        const maxLoadKg = body.vehicle_type === 'goods'
            ? (body.max_load_capacity_kg ?? category.default_capacity_kg)
            : null;
        const dims = body.vehicle_type === 'goods'
            ? (body.loading_dimensions_ft ?? category.default_dimensions_ft)
            : null;
        const vehicle = await repository_1.repo.createVehicle({
            driver_id: req.user.id,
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
        (0, http_1.sendSuccess)(res, vehicle, 'Vehicle registered and pending admin verification', 201);
    }
    catch (err) {
        next(err);
    }
});
exports.vehicleRouter.patch('/:vehicleId', auth_1.authenticate, (0, auth_1.requireRole)('driver'), async (req, res, next) => {
    try {
        const existing = await repository_1.repo.findVehicleById(String(req.params.vehicleId));
        if (!existing || existing.driver_id !== req.user.id) {
            throw new http_1.AppError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
        }
        const patch = req.body;
        const allowed = {};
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
            if (patch[key] !== undefined)
                allowed[key] = patch[key];
        }
        const updated = await repository_1.repo.updateVehicle(existing.id, allowed);
        (0, http_1.sendSuccess)(res, updated, 'Vehicle updated');
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=vehicle.routes.js.map