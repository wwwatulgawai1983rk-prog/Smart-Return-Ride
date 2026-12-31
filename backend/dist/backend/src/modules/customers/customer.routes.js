"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.customerRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const http_1 = require("../../common/http");
const repository_1 = require("../../db/repository");
const auth_1 = require("../../middleware/auth");
const validate_1 = require("../../middleware/validate");
exports.customerRouter = (0, express_1.Router)();
exports.customerRouter.use(auth_1.authenticate, (0, auth_1.requireRole)('customer'));
exports.customerRouter.get('/profile', async (req, res, next) => {
    try {
        const user = await repository_1.repo.findUserById(req.user.id);
        if (!user)
            throw new http_1.AppError(404, 'USER_NOT_FOUND', 'Customer not found');
        const saved_addresses = await repository_1.repo.listSavedAddresses(user.id);
        const { password_hash: _ph, ...safeUser } = user;
        (0, http_1.sendSuccess)(res, { ...safeUser, saved_addresses });
    }
    catch (err) {
        next(err);
    }
});
const updateProfileSchema = zod_1.z.object({
    full_name: zod_1.z.string().min(2).max(120).optional(),
    email: zod_1.z.string().email().optional(),
    avatar_url: zod_1.z.string().url().optional(),
    preferred_language: zod_1.z.enum(['en', 'hi', 'mr']).optional(),
    fcm_token: zod_1.z.string().min(5).optional(),
});
exports.customerRouter.patch('/profile', (0, validate_1.validateBody)(updateProfileSchema), async (req, res, next) => {
    try {
        const updated = await repository_1.repo.updateUser(req.user.id, req.body);
        if (!updated)
            throw new http_1.AppError(404, 'USER_NOT_FOUND', 'Customer not found');
        const { password_hash: _ph, ...safeUser } = updated;
        (0, http_1.sendSuccess)(res, safeUser, 'Profile updated');
    }
    catch (err) {
        next(err);
    }
});
exports.customerRouter.get('/addresses', async (req, res, next) => {
    try {
        const addresses = await repository_1.repo.listSavedAddresses(req.user.id);
        (0, http_1.sendSuccess)(res, addresses);
    }
    catch (err) {
        next(err);
    }
});
const addressSchema = zod_1.z.object({
    label: zod_1.z.string().min(1).max(50),
    address_text: zod_1.z.string().min(3),
    city: zod_1.z.string().min(2).max(100),
    state: zod_1.z.string().min(2).max(100).default('Maharashtra'),
    lat: zod_1.z.number().min(-90).max(90),
    lng: zod_1.z.number().min(-180).max(180),
});
exports.customerRouter.post('/addresses', (0, validate_1.validateBody)(addressSchema), async (req, res, next) => {
    try {
        const body = req.body;
        const created = await repository_1.repo.createSavedAddress({
            user_id: req.user.id,
            label: body.label,
            address_text: body.address_text,
            city: body.city,
            state: body.state,
            lat: body.lat,
            lng: body.lng,
        });
        (0, http_1.sendSuccess)(res, created, 'Saved address created', 201);
    }
    catch (err) {
        next(err);
    }
});
exports.customerRouter.delete('/addresses/:addressId', async (req, res, next) => {
    try {
        const deleted = await repository_1.repo.deleteSavedAddress(req.user.id, req.params.addressId);
        if (!deleted)
            throw new http_1.AppError(404, 'ADDRESS_NOT_FOUND', 'Saved address not found');
        (0, http_1.sendSuccess)(res, { deleted: true });
    }
    catch (err) {
        next(err);
    }
});
const travelRequestSchema = zod_1.z.object({
    origin_city: zod_1.z.string().min(2),
    destination_city: zod_1.z.string().min(2),
    travel_date: zod_1.z.string().min(8),
    travel_time: zod_1.z.string().min(4),
    passengers: zod_1.z.preprocess(v => Number(v) || 1, zod_1.z.number().int().positive().default(1)),
    bags: zod_1.z.preprocess(v => Number(v) || 0, zod_1.z.number().int().min(0).default(0)),
    luggage_bags: zod_1.z.preprocess(v => Number(v) || 0, zod_1.z.number().int().min(0).optional()),
    vehicle_category: zod_1.z.string().optional().nullable(),
    requirement_type: zod_1.z.enum(['passenger', 'goods']).default('passenger'),
    max_budget_inr: zod_1.z.preprocess(v => (v ? Number(v) : null), zod_1.z.number().positive().optional().nullable()),
    pickup_landmark: zod_1.z.string().max(300).optional().nullable(),
    drop_landmark: zod_1.z.string().max(300).optional().nullable(),
    intermediate_stops: zod_1.z.string().max(500).optional().nullable(),
    notes: zod_1.z.string().max(500).optional().nullable(),
}).passthrough();
async function handleCreateTravelRequest(req, res, next) {
    try {
        const body = travelRequestSchema.parse(req.body);
        const created = await repository_1.repo.createCustomerTravelRequest({
            customer_id: req.user.id,
            ...body,
        });
        (0, http_1.sendSuccess)(res, created, 'Travel request published successfully', 201);
    }
    catch (err) {
        next(err);
    }
}
async function handleListTravelRequests(req, res, next) {
    try {
        const list = await repository_1.repo.listCustomerTravelRequests({ customerId: req.user.id });
        (0, http_1.sendSuccess)(res, list);
    }
    catch (err) {
        next(err);
    }
}
// Support all route aliases for bulletproof route matching
exports.customerRouter.post(['/travel-requests', '/travel-request', '/customers/travel-requests', '/customer-travel-requests', '/'], handleCreateTravelRequest);
exports.customerRouter.get(['/travel-requests', '/travel-request', '/customers/travel-requests', '/customer-travel-requests', '/'], handleListTravelRequests);
exports.customerRouter.get(['/travel-requests/:requestId/offers', '/customers/travel-requests/:requestId/offers'], async (req, res, next) => {
    try {
        const offers = await repository_1.repo.listDriverOffersForRequest(String(req.params.requestId));
        (0, http_1.sendSuccess)(res, offers);
    }
    catch (err) {
        next(err);
    }
});
exports.customerRouter.post(['/travel-requests/:requestId/offers/:offerId/respond', '/customers/travel-requests/:requestId/offers/:offerId/respond'], async (req, res, next) => {
    try {
        const action = req.body?.action;
        if (action !== 'accept' && action !== 'reject') {
            throw new http_1.AppError(400, 'INVALID_ACTION', "action must be 'accept' or 'reject'");
        }
        const updated = await repository_1.repo.updateDriverOfferStatus(String(req.params.offerId), action === 'accept' ? 'accepted' : 'rejected');
        (0, http_1.sendSuccess)(res, { offer: updated }, `Offer ${action}ed successfully`);
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=customer.routes.js.map