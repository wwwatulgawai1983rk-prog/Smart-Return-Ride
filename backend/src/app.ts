import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { ENV } from './config/env';
import { testConnection } from './config/database';
import { AppError, sendError } from './common/http';
import { repo } from './db/repository';
import { errorHandler } from './middleware/validate';
import { adminRouter } from './modules/admin/admin.routes';
import { adminAuthRouter, authRouter } from './modules/auth/auth.routes';
import { bookingRouter, complaintRouter } from './modules/bookings/booking.routes';
import { customerRouter } from './modules/customers/customer.routes';
import { driverRouter } from './modules/drivers/driver.routes';
import { mapsRouter } from './modules/maps/maps.routes';
import { notificationRouter } from './modules/notifications/notification.routes';
import { getOtpProviderStatus } from './modules/notifications/notifyHelper';
import { paymentRouter } from './modules/payments/payment.routes';
import { trackingRouter } from './modules/tracking/tracking.routes';
import { tripRouter } from './modules/trips/trip.routes';
import { vehicleRouter } from './modules/vehicles/vehicle.routes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Native Android/mobile clients omit Origin header; allow them.
        if (!origin || ENV.NODE_ENV !== 'production' || ENV.CORS_ORIGINS.includes(origin)) {
          callback(null, true);
        } else {
          callback(new AppError(403, 'CORS_ORIGIN_DENIED', 'CORS origin not allowed'));
        }
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (ENV.NODE_ENV !== 'test') {
    app.use(
      '/api/v1',
      rateLimit({
        windowMs: ENV.RATE_LIMIT_WINDOW_MS,
        max: ENV.RATE_LIMIT_MAX,
        standardHeaders: true,
        legacyHeaders: false,
      })
    );
  }

  app.get(['/health', '/api/v1/health'], async (_req, res) => {
    let dbConnected = true;
    if (!repo.isMemoryMode()) {
      dbConnected = await testConnection();
    }
    const otpStatus = getOtpProviderStatus();

    const dbHealthy = dbConnected || ENV.NODE_ENV !== 'production';
    const overallStatus = !dbHealthy
      ? 'unhealthy'
      : otpStatus.configured
        ? 'healthy'
        : 'degraded';

    res.status(dbHealthy ? 200 : 503).json({
      success: dbHealthy,
      status: overallStatus,
      service: 'Smart Return Ride Backend',
      db_status: dbConnected ? (repo.isMemoryMode() ? 'in-memory' : 'connected') : 'unavailable',
      otp_provider: {
        configured: otpStatus.configured,
        provider: otpStatus.provider,
        mode: otpStatus.mode,
        ...(otpStatus.issue ? { issue: otpStatus.issue } : {}),
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.use((req, res, next) => {
    console.info(`[REQ] ${req.method} ${req.originalUrl} (url=${req.url})`);
    next();
  });

  // Support both /api/v1/* and /* path mounts for bulletproof routing
  app.use(['/api/v1/auth', '/auth'], authRouter);
  app.use(['/api/v1/admin/auth', '/admin/auth'], adminAuthRouter);
  app.use(['/api/v1/customers', '/customers', '/api/v1/customer-travel-requests', '/customer-travel-requests'], customerRouter);
  app.use(['/api/v1/drivers', '/drivers'], driverRouter);
  app.use(['/api/v1/vehicles', '/vehicles'], vehicleRouter);
  app.use(['/api/v1/trips', '/trips'], tripRouter);
  app.use(['/api/v1/bookings', '/bookings'], bookingRouter);
  app.use(['/api/v1/complaints', '/complaints'], complaintRouter);
  app.use(['/api/v1/maps', '/maps'], mapsRouter);
  app.use(['/api/v1/tracking', '/tracking'], trackingRouter);
  app.use(['/api/v1/payments', '/payments'], paymentRouter);
  app.use(['/api/v1/notifications', '/notifications'], notificationRouter);
  app.use(['/api/v1/admin', '/admin'], adminRouter);

  app.use((_req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'API endpoint not found');
  });

  app.use(errorHandler);
  return app;
}
