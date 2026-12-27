"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const helmet_1 = __importDefault(require("helmet"));
const env_1 = require("./config/env");
const http_1 = require("./common/http");
const repository_1 = require("./db/repository");
const validate_1 = require("./middleware/validate");
const admin_routes_1 = require("./modules/admin/admin.routes");
const auth_routes_1 = require("./modules/auth/auth.routes");
const booking_routes_1 = require("./modules/bookings/booking.routes");
const customer_routes_1 = require("./modules/customers/customer.routes");
const driver_routes_1 = require("./modules/drivers/driver.routes");
const maps_routes_1 = require("./modules/maps/maps.routes");
const notification_routes_1 = require("./modules/notifications/notification.routes");
const payment_routes_1 = require("./modules/payments/payment.routes");
const tracking_routes_1 = require("./modules/tracking/tracking.routes");
const trip_routes_1 = require("./modules/trips/trip.routes");
const vehicle_routes_1 = require("./modules/vehicles/vehicle.routes");
function createApp() {
    const app = (0, express_1.default)();
    app.use((0, helmet_1.default)());
    app.use((0, cors_1.default)({
        origin: (origin, callback) => {
            if (!origin || env_1.ENV.NODE_ENV !== 'production' || env_1.ENV.CORS_ORIGINS.includes(origin)) {
                callback(null, true);
            }
            else {
                callback(new Error('CORS origin not allowed'));
            }
        },
        credentials: true,
    }));
    app.use(express_1.default.json({ limit: '5mb' }));
    app.use(express_1.default.urlencoded({ extended: true }));
    if (env_1.ENV.NODE_ENV !== 'test') {
        app.use('/api/v1', (0, express_rate_limit_1.default)({
            windowMs: env_1.ENV.RATE_LIMIT_WINDOW_MS,
            max: env_1.ENV.RATE_LIMIT_MAX,
            standardHeaders: true,
            legacyHeaders: false,
        }));
    }
    app.get('/api/v1/health', (_req, res) => {
        (0, http_1.sendSuccess)(res, {
            status: 'ok',
            service: 'smart-return-ride-backend',
            db_mode: repository_1.repo.isMemoryMode() ? 'in-memory' : 'postgresql',
            timestamp: new Date().toISOString(),
        });
    });
    app.use('/api/v1/auth', auth_routes_1.authRouter);
    app.use('/api/v1/admin/auth', auth_routes_1.adminAuthRouter);
    app.use('/api/v1/customers', customer_routes_1.customerRouter);
    app.use('/api/v1/drivers', driver_routes_1.driverRouter);
    app.use('/api/v1/vehicles', vehicle_routes_1.vehicleRouter);
    app.use('/api/v1/trips', trip_routes_1.tripRouter);
    app.use('/api/v1/bookings', booking_routes_1.bookingRouter);
    app.use('/api/v1/complaints', booking_routes_1.complaintRouter);
    app.use('/api/v1/maps', maps_routes_1.mapsRouter);
    app.use('/api/v1/tracking', tracking_routes_1.trackingRouter);
    app.use('/api/v1/payments', payment_routes_1.paymentRouter);
    app.use('/api/v1/notifications', notification_routes_1.notificationRouter);
    app.use('/api/v1/admin', admin_routes_1.adminRouter);
    app.use((_req, res) => {
        (0, http_1.sendError)(res, 404, 'NOT_FOUND', 'API endpoint not found');
    });
    app.use(validate_1.errorHandler);
    return app;
}
//# sourceMappingURL=app.js.map