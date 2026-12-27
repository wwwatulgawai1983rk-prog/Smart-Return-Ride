import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { ENV } from './config/env';
import { sendError, sendSuccess } from './common/http';
import { repo } from './db/repository';
import { errorHandler } from './middleware/validate';
import { adminRouter } from './modules/admin/admin.routes';
import { adminAuthRouter, authRouter } from './modules/auth/auth.routes';
import { bookingRouter, complaintRouter } from './modules/bookings/booking.routes';
import { customerRouter } from './modules/customers/customer.routes';
import { driverRouter } from './modules/drivers/driver.routes';
import { mapsRouter } from './modules/maps/maps.routes';
import { notificationRouter } from './modules/notifications/notification.routes';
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
        if (!origin || ENV.NODE_ENV !== 'production' || ENV.CORS_ORIGINS.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error('CORS origin not allowed'));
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

  app.get(['/health', '/api/v1/health'], (_req, res) => {
    sendSuccess(res, {
      status: 'ok',
      service: 'smart-return-ride-backend',
      db_mode: repo.isMemoryMode() ? 'in-memory' : 'postgresql',
      timestamp: new Date().toISOString(),
    });
  });

  // Support both /api/v1/* and /* path mounts for bulletproof routing
  app.use(['/api/v1/auth', '/auth'], authRouter);
  app.use(['/api/v1/admin/auth', '/admin/auth'], adminAuthRouter);
  app.use(['/api/v1/customers', '/customers'], customerRouter);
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
