"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.driverRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../common/http");
const repository_1 = require("../../db/repository");
const auth_1 = require("../../middleware/auth");
const validate_1 = require("../../middleware/validate");
exports.driverRouter = (0, express_1.Router)();
exports.driverRouter.use(auth_1.authenticate, (0, auth_1.requireRole)('driver'));
exports.driverRouter.get('/profile', async (req, res, next) => {
    try {
        const user = await repository_1.repo.findUserById(req.user.id);
        if (!user)
            throw new http_1.AppError(404, 'USER_NOT_FOUND', 'Driver not found');
        const driver_profile = await repository_1.repo.getDriverProfile(user.id);
        const vehicles = await repository_1.repo.listDriverVehicles(user.id);
        const { password_hash: _ph, ...safeUser } = user;
        (0, http_1.sendSuccess)(res, { user: safeUser, driver_profile, vehicles });
    }
    catch (err) {
        next(err);
    }
});
const driverProfilePatchSchema = zod_1.z.object({
    full_name: zod_1.z.string().min(2).max(120).optional(),
    email: zod_1.z.string().email().optional(),
    avatar_url: zod_1.z.string().url().optional(),
    preferred_language: zod_1.z.enum(['en', 'hi', 'mr']).optional(),
    fcm_token: zod_1.z.string().min(5).optional(),
    is_available: zod_1.z.boolean().optional(),
});
exports.driverRouter.patch('/profile', (0, validate_1.validateBody)(driverProfilePatchSchema), async (req, res, next) => {
    try {
        const { is_available, ...userPatch } = req.body;
        if (Object.keys(userPatch).length > 0) {
            await repository_1.repo.updateUser(req.user.id, userPatch);
        }
        if (is_available !== undefined) {
            await repository_1.repo.updateDriverProfile(req.user.id, { is_available });
        }
        const user = await repository_1.repo.findUserById(req.user.id);
        const driver_profile = await repository_1.repo.getDriverProfile(req.user.id);
        const { password_hash: _ph, ...safeUser } = user;
        (0, http_1.sendSuccess)(res, { user: safeUser, driver_profile }, 'Driver profile updated');
    }
    catch (err) {
        next(err);
    }
});
const kycSchema = zod_1.z.object({
    driving_licence_number: zod_1.z.string().min(5).max(40),
    driving_licence_url: zod_1.z.string().min(5),
    aadhaar_last4: zod_1.z.string().regex(/^\d{4}$/, 'Aadhaar last 4 digits must be numeric'),
});
exports.driverRouter.post('/kyc', (0, validate_1.validateBody)(kycSchema), async (req, res, next) => {
    try {
        const body = req.body;
        const profile = await repository_1.repo.upsertDriverKyc(req.user.id, body);
        (0, http_1.sendSuccess)(res, profile, 'KYC submitted for admin verification');
    }
    catch (err) {
        next(err);
    }
});
exports.driverRouter.get('/dashboard', async (req, res, next) => {
    try {
        const profile = await repository_1.repo.getDriverProfile(req.user.id);
        const pTrips = await repository_1.repo.listPassengerTrips({ driverId: req.user.id });
        const gTrips = await repository_1.repo.listGoodsTrips({ driverId: req.user.id });
        const bookings = await repository_1.repo.listBookings({ driverId: req.user.id });
        const activePTrips = pTrips.filter(t => ['active', 'ongoing'].includes(t.status));
        const activeGTrips = gTrips.filter(t => ['active', 'ongoing'].includes(t.status));
        const incomingRequests = bookings.filter(b => b.status === 'pending');
        const upcomingBookings = bookings.filter(b => ['pending', 'accepted', 'confirmed', 'ongoing'].includes(b.status));
        const availableSeatsTotal = activePTrips.reduce((sum, t) => sum + Math.max(0, t.total_seats_available - t.booked_seats_count), 0);
        const availableCapacityKgTotal = activeGTrips.reduce((sum, t) => sum + Number(t.available_capacity_kg), 0);
        const expectedEarningsInr = upcomingBookings.reduce((sum, b) => sum + Number(b.driver_payout_inr), 0);
        (0, http_1.sendSuccess)(res, {
            kyc_status: profile?.kyc_status ?? 'pending',
            active_trips_count: activePTrips.length + activeGTrips.length,
            incoming_requests_count: incomingRequests.length,
            available_seats_total: availableSeatsTotal,
            available_capacity_kg_total: Number(availableCapacityKgTotal.toFixed(2)),
            expected_earnings_inr: Number(expectedEarningsInr.toFixed(2)),
            completed_trips: profile?.total_trips ?? 0,
            total_earnings_inr: profile?.total_earnings_inr ?? 0,
            rating_avg: profile?.rating_avg ?? 5.0,
            total_ratings: profile?.total_ratings ?? 0,
            upcoming_bookings: upcomingBookings.slice(0, 10),
        });
    }
    catch (err) {
        next(err);
    }
});
exports.driverRouter.get('/customer-travel-requests', async (req, res, next) => {
    try {
        const list = await repository_1.repo.listAllActiveCustomerTravelRequests();
        (0, http_1.sendSuccess)(res, list);
    }
    catch (err) {
        next(err);
    }
});
const driverOfferSchema = zod_1.z.object({
    offered_fare_inr: zod_1.z.number().positive(),
    message: zod_1.z.string().max(400).optional().nullable(),
});
exports.driverRouter.post('/customer-travel-requests/:requestId/offers', (0, validate_1.validateBody)(driverOfferSchema), async (req, res, next) => {
    try {
        const body = req.body;
        const requests = await repository_1.repo.listCustomerTravelRequests();
        const request = requests.find(r => r.id === req.params.requestId);
        if (!request)
            throw new http_1.AppError(404, 'REQUEST_NOT_FOUND', 'Travel request not found');
        const offer = await repository_1.repo.createDriverOffer({
            request_id: request.id,
            driver_id: req.user.id,
            offered_fare_inr: body.offered_fare_inr,
            message: body.message,
        });
        (0, http_1.sendSuccess)(res, offer, 'Travel offer sent to customer successfully', 201);
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=driver.routes.js.map