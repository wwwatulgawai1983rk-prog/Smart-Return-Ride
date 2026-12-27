"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminRouter = void 0;
const express_1 = require("express");
const http_1 = require("../../common/http");
const repository_1 = require("../../db/repository");
const auth_1 = require("../../middleware/auth");
const notifyHelper_1 = require("../notifications/notifyHelper");
exports.adminRouter = (0, express_1.Router)();
exports.adminRouter.use(auth_1.authenticate, (0, auth_1.requireRole)('admin'));
async function audit(req, action, entityType, entityId, previousValue, newValue) {
    await repository_1.repo.addAuditLog({
        admin_id: req.user.id,
        action,
        entity_type: entityType,
        entity_id: entityId,
        previous_value: previousValue,
        new_value: newValue,
        ip_address: req.ip ?? null,
        user_agent: req.headers['user-agent'] ?? null,
    });
}
// ── Dashboard KPIs ───────────────────────────────────────
exports.adminRouter.get('/dashboard/kpis', async (_req, res, next) => {
    try {
        const [customers, drivers, profiles, vehicles, pTrips, gTrips, bookings, payments] = await Promise.all([
            repository_1.repo.listUsersByRole('customer'),
            repository_1.repo.listUsersByRole('driver'),
            repository_1.repo.listAllDriverProfiles(),
            repository_1.repo.listAllVehicles(),
            repository_1.repo.listPassengerTrips(),
            repository_1.repo.listGoodsTrips(),
            repository_1.repo.listBookings(),
            repository_1.repo.listPayments(),
        ]);
        const verifiedDrivers = profiles.filter(p => p.kyc_status === 'verified').length;
        const pendingDrivers = profiles.filter(p => p.kyc_status === 'pending' || p.kyc_status === 'under_review').length;
        const passengerBookings = bookings.filter(b => b.booking_type === 'passenger').length;
        const goodsBookings = bookings.filter(b => b.booking_type === 'goods').length;
        const activeTrips = pTrips.filter(t => ['active', 'ongoing'].includes(t.status)).length +
            gTrips.filter(t => ['active', 'ongoing'].includes(t.status)).length;
        const completedTrips = pTrips.filter(t => t.status === 'completed').length +
            gTrips.filter(t => t.status === 'completed').length;
        const cancelledBookings = bookings.filter(b => b.status === 'cancelled').length;
        const paidPayments = payments.filter(p => p.status === 'paid');
        const totalRevenueInr = paidPayments.reduce((s, p) => s + Number(p.amount_inr), 0);
        const totalCommissionInr = paidPayments.reduce((s, p) => s + Number(p.platform_commission_inr), 0);
        const totalDriverEarningsInr = paidPayments.reduce((s, p) => s + Number(p.driver_payout_inr), 0);
        const pendingPaymentsInr = bookings
            .filter(b => ['pending', 'accepted'].includes(b.status))
            .reduce((s, b) => s + Number(b.total_payable_inr), 0);
        (0, http_1.sendSuccess)(res, {
            total_customers: customers.length,
            total_drivers: drivers.length,
            verified_drivers: verifiedDrivers,
            pending_driver_approvals: pendingDrivers,
            total_registered_vehicles: vehicles.length,
            passenger_bookings: passengerBookings,
            goods_bookings: goodsBookings,
            available_return_trips: pTrips.filter(t => t.status === 'active' && t.trip_type === 'empty_return').length +
                gTrips.filter(t => t.status === 'active' && t.trip_type === 'empty_return').length,
            active_trips: activeTrips,
            completed_trips: completedTrips,
            cancelled_bookings: cancelledBookings,
            total_revenue_inr: Number(totalRevenueInr.toFixed(2)),
            total_platform_commission_inr: Number(totalCommissionInr.toFixed(2)),
            driver_earnings_inr: Number(totalDriverEarningsInr.toFixed(2)),
            pending_payments_inr: Number(pendingPaymentsInr.toFixed(2)),
            recent_bookings: bookings.slice(0, 8),
        });
    }
    catch (err) {
        next(err);
    }
});
// ── Customers Management ─────────────────────────────────
exports.adminRouter.get('/customers', async (req, res, next) => {
    try {
        const q = String(req.query.q ?? '').trim().toLowerCase();
        const isBlockedFilter = req.query.is_blocked;
        const customers = await repository_1.repo.listUsersByRole('customer');
        const bookings = await repository_1.repo.listBookings();
        const filtered = customers
            .filter(c => {
            if (q) {
                const hay = `${c.full_name} ${c.phone ?? ''} ${c.email ?? ''}`.toLowerCase();
                if (!hay.includes(q))
                    return false;
            }
            if (isBlockedFilter === 'true' && !c.is_blocked)
                return false;
            if (isBlockedFilter === 'false' && c.is_blocked)
                return false;
            return true;
        })
            .map(c => {
            const { password_hash: _ph, ...safe } = c;
            const userBookings = bookings.filter(b => b.customer_id === c.id);
            return {
                ...safe,
                total_bookings: userBookings.length,
                total_spent_inr: Number(userBookings
                    .filter(b => b.status !== 'cancelled' && b.status !== 'rejected')
                    .reduce((s, b) => s + Number(b.total_payable_inr), 0)
                    .toFixed(2)),
            };
        });
        (0, http_1.sendSuccess)(res, filtered);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.patch('/customers/:id', async (req, res, next) => {
    try {
        const existing = await repository_1.repo.findUserById(req.params.id);
        if (!existing || existing.role !== 'customer') {
            throw new http_1.AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found');
        }
        const patch = {};
        if (req.body.full_name)
            patch.full_name = String(req.body.full_name);
        if (req.body.email !== undefined)
            patch.email = req.body.email;
        if (req.body.preferred_language)
            patch.preferred_language = req.body.preferred_language;
        const updated = await repository_1.repo.updateUser(existing.id, patch);
        await audit(req, 'CUSTOMER_UPDATED', 'user', existing.id, existing, updated);
        const { password_hash: _ph, ...safe } = updated;
        (0, http_1.sendSuccess)(res, safe);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.post('/customers/:id/block', async (req, res, next) => {
    try {
        const existing = await repository_1.repo.findUserById(req.params.id);
        if (!existing || existing.role !== 'customer') {
            throw new http_1.AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found');
        }
        const isBlocked = Boolean(req.body?.is_blocked);
        const blockReason = isBlocked ? String(req.body?.block_reason ?? 'Blocked by admin') : null;
        const updated = await repository_1.repo.updateUser(existing.id, {
            is_blocked: isBlocked,
            block_reason: blockReason,
        });
        await audit(req, isBlocked ? 'CUSTOMER_BLOCKED' : 'CUSTOMER_UNBLOCKED', 'user', existing.id, { is_blocked: existing.is_blocked }, { is_blocked: isBlocked, block_reason: blockReason });
        const { password_hash: _ph, ...safe } = updated;
        (0, http_1.sendSuccess)(res, safe);
    }
    catch (err) {
        next(err);
    }
});
// ── Drivers Management & KYC Verification ────────────────
exports.adminRouter.get('/drivers', async (req, res, next) => {
    try {
        const q = String(req.query.q ?? '').trim().toLowerCase();
        const kycFilter = typeof req.query.kyc_status === 'string' ? req.query.kyc_status : '';
        const [drivers, profiles, vehicles] = await Promise.all([
            repository_1.repo.listUsersByRole('driver'),
            repository_1.repo.listAllDriverProfiles(),
            repository_1.repo.listAllVehicles(),
        ]);
        const profByUser = new Map(profiles.map(p => [p.user_id, p]));
        const rows = drivers
            .map(d => {
            const { password_hash: _ph, ...safe } = d;
            const profile = profByUser.get(d.id) ?? null;
            const driverVehicles = vehicles.filter(v => v.driver_id === d.id);
            return { ...safe, driver_profile: profile, vehicles: driverVehicles };
        })
            .filter(row => {
            if (kycFilter && row.driver_profile?.kyc_status !== kycFilter)
                return false;
            if (q) {
                const hay = `${row.full_name} ${row.phone ?? ''} ${row.driver_profile?.driving_licence_number ?? ''}`.toLowerCase();
                if (!hay.includes(q))
                    return false;
            }
            return true;
        });
        (0, http_1.sendSuccess)(res, rows);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.post('/drivers/:id/kyc', async (req, res, next) => {
    try {
        const driver = await repository_1.repo.findUserById(req.params.id);
        if (!driver || driver.role !== 'driver') {
            throw new http_1.AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');
        }
        const status = req.body?.status;
        if (status !== 'verified' && status !== 'rejected') {
            throw new http_1.AppError(400, 'INVALID_STATUS', "status must be 'verified' or 'rejected'");
        }
        const reason = status === 'rejected' ? String(req.body?.rejection_reason ?? 'Documents rejected') : null;
        const prev = await repository_1.repo.getDriverProfile(driver.id);
        const updated = await repository_1.repo.updateDriverProfile(driver.id, {
            kyc_status: status,
            kyc_rejection_reason: reason,
            verified_by: status === 'verified' ? req.user.id : null,
            verified_at: status === 'verified' ? new Date().toISOString() : null,
            is_available: status === 'verified',
        });
        await audit(req, `DRIVER_KYC_${status.toUpperCase()}`, 'driver_profile', driver.id, prev, updated);
        await (0, notifyHelper_1.notifyUser)({
            userId: driver.id,
            title: status === 'verified' ? 'KYC Verified' : 'KYC Rejected',
            body: status === 'verified'
                ? 'Your driver KYC is verified! You can now publish return trips.'
                : `Your driver KYC was rejected: ${reason}`,
            notificationType: 'driver_kyc',
            referenceType: 'driver',
            referenceId: driver.id,
        });
        (0, http_1.sendSuccess)(res, updated, `Driver KYC ${status}`);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.post('/drivers/:id/block', async (req, res, next) => {
    try {
        const driver = await repository_1.repo.findUserById(req.params.id);
        if (!driver || driver.role !== 'driver') {
            throw new http_1.AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');
        }
        const isBlocked = Boolean(req.body?.is_blocked);
        const blockReason = isBlocked ? String(req.body?.block_reason ?? 'Blocked by admin') : null;
        const updated = await repository_1.repo.updateUser(driver.id, {
            is_blocked: isBlocked,
            block_reason: blockReason,
        });
        await audit(req, isBlocked ? 'DRIVER_BLOCKED' : 'DRIVER_UNBLOCKED', 'user', driver.id, { is_blocked: driver.is_blocked }, { is_blocked: isBlocked, block_reason: blockReason });
        const { password_hash: _ph, ...safe } = updated;
        (0, http_1.sendSuccess)(res, safe);
    }
    catch (err) {
        next(err);
    }
});
// ── Vehicles & Categories ────────────────────────────────
exports.adminRouter.get('/vehicles', async (req, res, next) => {
    try {
        const vehicleType = typeof req.query.vehicle_type === 'string' ? req.query.vehicle_type : '';
        const approvalStatus = typeof req.query.approval_status === 'string' ? req.query.approval_status : '';
        const q = String(req.query.q ?? '').trim().toLowerCase();
        const [vehicles, drivers, categories] = await Promise.all([
            repository_1.repo.listAllVehicles(),
            repository_1.repo.listUsersByRole('driver'),
            repository_1.repo.listVehicleCategories(),
        ]);
        const driverById = new Map(drivers.map(d => [d.id, d]));
        const catById = new Map(categories.map(c => [c.id, c]));
        const rows = vehicles
            .filter(v => {
            if (vehicleType && v.vehicle_type !== vehicleType)
                return false;
            if (approvalStatus && v.approval_status !== approvalStatus)
                return false;
            if (q) {
                const drv = driverById.get(v.driver_id);
                const hay = `${v.registration_number} ${v.make_model} ${drv?.full_name ?? ''}`.toLowerCase();
                if (!hay.includes(q))
                    return false;
            }
            return true;
        })
            .map(v => ({
            ...v,
            driver_name: driverById.get(v.driver_id)?.full_name ?? 'Unknown',
            category: catById.get(v.category_id) ?? null,
        }));
        (0, http_1.sendSuccess)(res, rows);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.post('/vehicles/:id/approve', async (req, res, next) => {
    try {
        const vehicle = await repository_1.repo.findVehicleById(req.params.id);
        if (!vehicle)
            throw new http_1.AppError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
        const status = req.body?.status;
        if (status !== 'verified' && status !== 'rejected') {
            throw new http_1.AppError(400, 'INVALID_STATUS', "status must be 'verified' or 'rejected'");
        }
        const reason = status === 'rejected' ? String(req.body?.rejection_reason ?? 'Rejected by admin') : null;
        const updated = await repository_1.repo.updateVehicle(vehicle.id, {
            approval_status: status,
            rejection_reason: reason,
        });
        await audit(req, `VEHICLE_${status.toUpperCase()}`, 'vehicle', vehicle.id, vehicle, updated);
        await (0, notifyHelper_1.notifyUser)({
            userId: vehicle.driver_id,
            title: status === 'verified' ? 'Vehicle Approved' : 'Vehicle Rejected',
            body: status === 'verified'
                ? `Your vehicle ${vehicle.registration_number} is now verified.`
                : `Vehicle ${vehicle.registration_number} rejected: ${reason}`,
            notificationType: 'vehicle_approval',
            referenceType: 'vehicle',
            referenceId: vehicle.id,
        });
        (0, http_1.sendSuccess)(res, updated);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.get('/vehicle-categories', async (_req, res, next) => {
    try {
        const categories = await repository_1.repo.listVehicleCategories();
        (0, http_1.sendSuccess)(res, categories);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.post('/vehicle-categories', async (req, res, next) => {
    try {
        const b = req.body;
        const created = await repository_1.repo.createVehicleCategory({
            code: String(b.code),
            name_en: String(b.name_en),
            name_hi: String(b.name_hi ?? b.name_en),
            name_mr: String(b.name_mr ?? b.name_en),
            category_type: b.category_type === 'goods' ? 'goods' : 'passenger',
            default_seat_count: b.default_seat_count ?? null,
            default_seat_layout: b.default_seat_layout ?? null,
            default_capacity_kg: b.default_capacity_kg ?? null,
            default_dimensions_ft: b.default_dimensions_ft ?? null,
            base_rate_per_km_inr: Number(b.base_rate_per_km_inr ?? 10),
            is_active: b.is_active !== false,
        });
        await audit(req, 'CATEGORY_CREATED', 'vehicle_category', created.id, null, created);
        (0, http_1.sendSuccess)(res, created, 'Vehicle category created', 201);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.patch('/vehicle-categories/:id', async (req, res, next) => {
    try {
        const prev = await repository_1.repo.findVehicleCategoryById(req.params.id);
        if (!prev)
            throw new http_1.AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
        const updated = await repository_1.repo.updateVehicleCategory(prev.id, req.body);
        await audit(req, 'CATEGORY_UPDATED', 'vehicle_category', prev.id, prev, updated);
        (0, http_1.sendSuccess)(res, updated);
    }
    catch (err) {
        next(err);
    }
});
// ── Trips & Bookings Management ──────────────────────────
exports.adminRouter.get('/trips', async (_req, res, next) => {
    try {
        const [passengerTrips, goodsTrips, drivers] = await Promise.all([
            repository_1.repo.listPassengerTrips(),
            repository_1.repo.listGoodsTrips(),
            repository_1.repo.listUsersByRole('driver'),
        ]);
        const drvMap = new Map(drivers.map(d => [d.id, d.full_name]));
        (0, http_1.sendSuccess)(res, {
            passenger_trips: passengerTrips.map(t => ({ ...t, driver_name: drvMap.get(t.driver_id) ?? 'Driver' })),
            goods_trips: goodsTrips.map(t => ({ ...t, driver_name: drvMap.get(t.driver_id) ?? 'Driver' })),
        });
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.get('/bookings', async (req, res, next) => {
    try {
        const type = req.query.type === 'passenger' || req.query.type === 'goods' ? req.query.type : undefined;
        const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
        const city = String(req.query.city ?? '').trim().toLowerCase();
        const date = typeof req.query.date === 'string' ? req.query.date : '';
        const q = String(req.query.q ?? '').trim().toLowerCase();
        const [bookings, customers, drivers] = await Promise.all([
            repository_1.repo.listBookings({
                type,
                status,
                driverId: typeof req.query.driver_id === 'string' && req.query.driver_id ? req.query.driver_id : undefined,
                customerId: typeof req.query.customer_id === 'string' && req.query.customer_id
                    ? req.query.customer_id
                    : undefined,
            }),
            repository_1.repo.listUsersByRole('customer'),
            repository_1.repo.listUsersByRole('driver'),
        ]);
        const userMap = new Map([...customers, ...drivers].map(u => [u.id, u]));
        const filtered = bookings
            .filter(b => {
            if (city) {
                const hay = `${b.pickup_city} ${b.drop_city}`.toLowerCase();
                if (!hay.includes(city))
                    return false;
            }
            if (date && !b.created_at.startsWith(date))
                return false;
            if (q) {
                const cust = userMap.get(b.customer_id);
                const drv = userMap.get(b.driver_id);
                const hay = `${b.booking_code} ${b.pickup_city} ${b.drop_city} ${cust?.full_name ?? ''} ${drv?.full_name ?? ''}`.toLowerCase();
                if (!hay.includes(q))
                    return false;
            }
            return true;
        })
            .map(b => ({
            ...b,
            customer_name: userMap.get(b.customer_id)?.full_name ?? 'Customer',
            driver_name: userMap.get(b.driver_id)?.full_name ?? 'Driver',
        }));
        (0, http_1.sendSuccess)(res, filtered);
    }
    catch (err) {
        next(err);
    }
});
// ── Live Map Monitoring ──────────────────────────────────
exports.adminRouter.get('/live-map', async (_req, res, next) => {
    try {
        const [pTrips, gTrips, drivers, vehicles] = await Promise.all([
            repository_1.repo.listPassengerTrips(),
            repository_1.repo.listGoodsTrips(),
            repository_1.repo.listUsersByRole('driver'),
            repository_1.repo.listAllVehicles(),
        ]);
        const drvMap = new Map(drivers.map(d => [d.id, d]));
        const vehMap = new Map(vehicles.map(v => [v.id, v]));
        const activePassenger = pTrips.filter(t => ['active', 'ongoing'].includes(t.status));
        const activeGoods = gTrips.filter(t => ['active', 'ongoing'].includes(t.status));
        const liveDrivers = await Promise.all([
            ...activePassenger.map(t => ({ trip: t, trip_type: 'passenger' })),
            ...activeGoods.map(t => ({ trip: t, trip_type: 'goods' })),
        ].map(async ({ trip, trip_type }) => {
            const latest = await repository_1.repo.getLatestLocationForTrip(trip.id);
            const drv = drvMap.get(trip.driver_id);
            const veh = vehMap.get(trip.vehicle_id);
            return {
                trip_id: trip.id,
                trip_code: trip.trip_code,
                trip_type,
                status: trip.status,
                driver_id: trip.driver_id,
                driver_name: drv?.full_name ?? 'Driver',
                driver_phone: drv?.phone ?? null,
                vehicle_reg: veh?.registration_number ?? '',
                vehicle_model: veh?.make_model ?? '',
                origin_city: trip.origin_city,
                origin_lat: trip.origin_lat,
                origin_lng: trip.origin_lng,
                destination_city: trip.destination_city,
                destination_lat: trip.destination_lat,
                destination_lng: trip.destination_lng,
                is_sharing: latest?.is_sharing ?? trip.live_tracking_enabled,
                lat: latest?.lat ?? trip.origin_lat,
                lng: latest?.lng ?? trip.origin_lng,
                speed_kmph: latest?.speed_kmph ?? 0,
                heading_deg: latest?.heading_deg ?? 0,
                recorded_at: latest?.recorded_at ?? trip.updated_at,
            };
        }));
        (0, http_1.sendSuccess)(res, { active_trips: liveDrivers });
    }
    catch (err) {
        next(err);
    }
});
// ── Finance, Commission Rules, CSV Export ────────────────
exports.adminRouter.get('/finance/summary', async (_req, res, next) => {
    try {
        const [payments, bookings] = await Promise.all([repository_1.repo.listPayments(), repository_1.repo.listBookings()]);
        const paid = payments.filter(p => p.status === 'paid');
        const refunded = payments.filter(p => p.status === 'refunded');
        const pendingBookings = bookings.filter(b => ['pending', 'accepted'].includes(b.status));
        (0, http_1.sendSuccess)(res, {
            total_revenue_inr: Number(paid.reduce((s, p) => s + Number(p.amount_inr), 0).toFixed(2)),
            platform_commission_inr: Number(paid.reduce((s, p) => s + Number(p.platform_commission_inr), 0).toFixed(2)),
            driver_payouts_inr: Number(paid.reduce((s, p) => s + Number(p.driver_payout_inr), 0).toFixed(2)),
            refunded_amount_inr: Number(refunded.reduce((s, p) => s + Number(p.refund_amount_inr ?? p.amount_inr), 0).toFixed(2)),
            pending_payments_inr: Number(pendingBookings.reduce((s, b) => s + Number(b.total_payable_inr), 0).toFixed(2)),
            paid_transactions_count: paid.length,
            refunded_transactions_count: refunded.length,
        });
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.get('/finance/payments', async (_req, res, next) => {
    try {
        const payments = await repository_1.repo.listPayments();
        (0, http_1.sendSuccess)(res, payments);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.get('/finance/export.csv', async (_req, res, next) => {
    try {
        const payments = await repository_1.repo.listPayments();
        const header = 'id,booking_id,razorpay_order_id,razorpay_payment_id,amount_inr,platform_commission_inr,driver_payout_inr,status,paid_at,created_at';
        const lines = payments.map(p => [
            p.id,
            p.booking_id,
            p.razorpay_order_id,
            p.razorpay_payment_id ?? '',
            p.amount_inr,
            p.platform_commission_inr,
            p.driver_payout_inr,
            p.status,
            p.paid_at ?? '',
            p.created_at,
        ].join(','));
        const csv = [header, ...lines].join('\n');
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="srr-financial-report.csv"');
        res.status(200).send(csv);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.get('/commission-rules', async (_req, res, next) => {
    try {
        const rules = await repository_1.repo.listCommissionRules();
        (0, http_1.sendSuccess)(res, rules);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.put('/commission-rules/:serviceType', async (req, res, next) => {
    try {
        const st = req.params.serviceType;
        if (st !== 'passenger' && st !== 'goods') {
            throw new http_1.AppError(400, 'INVALID_SERVICE_TYPE', "serviceType must be 'passenger' or 'goods'");
        }
        const prev = await repository_1.repo.getCommissionRule(st);
        const updated = await repository_1.repo.upsertCommissionRule(st, req.body, req.user.id);
        await audit(req, 'COMMISSION_RULE_UPDATED', 'commission_rule', updated.id, prev, updated);
        (0, http_1.sendSuccess)(res, updated);
    }
    catch (err) {
        next(err);
    }
});
// ── Settings, Complaints & Audit Logs ────────────────────
exports.adminRouter.get('/settings', async (_req, res, next) => {
    try {
        const settings = await repository_1.repo.listSettings();
        (0, http_1.sendSuccess)(res, settings);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.put('/settings', async (req, res, next) => {
    try {
        const entries = Object.entries((req.body ?? {}));
        if (entries.length === 0) {
            throw new http_1.AppError(400, 'EMPTY_SETTINGS', 'Provide at least one setting key-value pair');
        }
        const results = [];
        for (const [key, value] of entries) {
            const prev = await repository_1.repo.getSetting(key);
            const updated = await repository_1.repo.upsertSetting(key, value, req.user.id);
            await audit(req, 'SETTING_UPDATED', 'app_setting', null, prev?.value ?? null, value);
            results.push(updated);
        }
        (0, http_1.sendSuccess)(res, results);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.get('/complaints', async (_req, res, next) => {
    try {
        const complaints = await repository_1.repo.listComplaints();
        (0, http_1.sendSuccess)(res, complaints);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.patch('/complaints/:id', async (req, res, next) => {
    try {
        const patch = {};
        if (req.body.status)
            patch.status = req.body.status;
        if (req.body.admin_notes !== undefined)
            patch.admin_notes = req.body.admin_notes;
        if (req.body.status === 'resolved' || req.body.status === 'closed') {
            patch.resolved_by = req.user.id;
        }
        const updated = await repository_1.repo.updateComplaint(req.params.id, patch);
        if (!updated)
            throw new http_1.AppError(404, 'COMPLAINT_NOT_FOUND', 'Complaint not found');
        await audit(req, 'COMPLAINT_UPDATED', 'complaint', updated.id, null, updated);
        (0, http_1.sendSuccess)(res, updated);
    }
    catch (err) {
        next(err);
    }
});
exports.adminRouter.get('/audit-logs', async (req, res, next) => {
    try {
        const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit ?? '100'), 10) || 100));
        const logs = await repository_1.repo.listAuditLogs(limit);
        (0, http_1.sendSuccess)(res, logs);
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=admin.routes.js.map