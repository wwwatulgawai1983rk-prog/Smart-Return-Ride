import { Router } from 'express';
import { z } from 'zod';
import { AppError, sendSuccess } from '../../common/http';
import { repo } from '../../db/repository';
import { authenticate, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

export const driverRouter = Router();
driverRouter.use(authenticate, requireRole('driver'));

driverRouter.get('/profile', async (req, res, next) => {
  try {
    const user = await repo.findUserById(req.user!.id);
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Driver not found');
    const driver_profile = await repo.getDriverProfile(user.id);
    const vehicles = await repo.listDriverVehicles(user.id);
    const { password_hash: _ph, ...safeUser } = user;
    sendSuccess(res, { user: safeUser, driver_profile, vehicles });
  } catch (err) {
    next(err);
  }
});

const driverProfilePatchSchema = z.object({
  full_name: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  avatar_url: z.string().url().optional(),
  preferred_language: z.enum(['en', 'hi', 'mr']).optional(),
  fcm_token: z.string().min(5).optional(),
  is_available: z.boolean().optional(),
});

driverRouter.patch('/profile', validateBody(driverProfilePatchSchema), async (req, res, next) => {
  try {
    const { is_available, ...userPatch } = req.body as z.infer<typeof driverProfilePatchSchema>;
    if (Object.keys(userPatch).length > 0) {
      await repo.updateUser(req.user!.id, userPatch);
    }
    if (is_available !== undefined) {
      await repo.updateDriverProfile(req.user!.id, { is_available });
    }
    const user = await repo.findUserById(req.user!.id);
    const driver_profile = await repo.getDriverProfile(req.user!.id);
    const { password_hash: _ph, ...safeUser } = user!;
    sendSuccess(res, { user: safeUser, driver_profile }, 'Driver profile updated');
  } catch (err) {
    next(err);
  }
});

const kycSchema = z.object({
  driving_licence_number: z.string().min(5).max(40),
  driving_licence_url: z.string().min(5),
  aadhaar_last4: z.string().regex(/^\d{4}$/, 'Aadhaar last 4 digits must be numeric'),
});

driverRouter.post('/kyc', validateBody(kycSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof kycSchema>;
    const profile = await repo.upsertDriverKyc(req.user!.id, body);
    sendSuccess(res, profile, 'KYC submitted for admin verification');
  } catch (err) {
    next(err);
  }
});

driverRouter.get('/dashboard', async (req, res, next) => {
  try {
    const profile = await repo.getDriverProfile(req.user!.id);
    const pTrips = await repo.listPassengerTrips({ driverId: req.user!.id });
    const gTrips = await repo.listGoodsTrips({ driverId: req.user!.id });
    const bookings = await repo.listBookings({ driverId: req.user!.id });

    const activePTrips = pTrips.filter(t => ['active', 'ongoing'].includes(t.status));
    const activeGTrips = gTrips.filter(t => ['active', 'ongoing'].includes(t.status));
    const incomingRequests = bookings.filter(b => b.status === 'pending');
    const upcomingBookings = bookings.filter(b =>
      ['pending', 'accepted', 'confirmed', 'ongoing'].includes(b.status)
    );

    const availableSeatsTotal = activePTrips.reduce(
      (sum, t) => sum + Math.max(0, t.total_seats_available - t.booked_seats_count),
      0
    );
    const availableCapacityKgTotal = activeGTrips.reduce(
      (sum, t) => sum + Number(t.available_capacity_kg),
      0
    );
    const expectedEarningsInr = upcomingBookings.reduce(
      (sum, b) => sum + Number(b.driver_payout_inr),
      0
    );

    sendSuccess(res, {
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
  } catch (err) {
    next(err);
  }
});

driverRouter.get('/customer-travel-requests', async (req, res, next) => {
  try {
    const list = await repo.listAllActiveCustomerTravelRequests();
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
});

const driverOfferSchema = z.object({
  offered_fare_inr: z.number().positive(),
  message: z.string().max(400).optional().nullable(),
});

driverRouter.post('/customer-travel-requests/:requestId/offers', validateBody(driverOfferSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof driverOfferSchema>;
    const requests = await repo.listCustomerTravelRequests();
    const request = requests.find(r => r.id === req.params.requestId);
    if (!request) throw new AppError(404, 'REQUEST_NOT_FOUND', 'Travel request not found');

    const offer = await repo.createDriverOffer({
      request_id: request.id,
      driver_id: req.user!.id,
      offered_fare_inr: body.offered_fare_inr,
      message: body.message,
    });

    sendSuccess(res, offer, 'Travel offer sent to customer successfully', 201);
  } catch (err) {
    next(err);
  }
});
