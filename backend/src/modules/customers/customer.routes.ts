import { Router } from 'express';
import { z } from 'zod';
import { AppError, sendSuccess } from '../../common/http';
import { repo } from '../../db/repository';
import { authenticate, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

export const customerRouter = Router();
customerRouter.use(authenticate, requireRole('customer'));

customerRouter.get('/profile', async (req, res, next) => {
  try {
    const user = await repo.findUserById(req.user!.id);
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Customer not found');
    const saved_addresses = await repo.listSavedAddresses(user.id);
    const { password_hash: _ph, ...safeUser } = user;
    sendSuccess(res, { ...safeUser, saved_addresses });
  } catch (err) {
    next(err);
  }
});

const updateProfileSchema = z.object({
  full_name: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  avatar_url: z.string().url().optional(),
  preferred_language: z.enum(['en', 'hi', 'mr']).optional(),
  fcm_token: z.string().min(5).optional(),
});

customerRouter.patch('/profile', validateBody(updateProfileSchema), async (req, res, next) => {
  try {
    const updated = await repo.updateUser(req.user!.id, req.body);
    if (!updated) throw new AppError(404, 'USER_NOT_FOUND', 'Customer not found');
    const { password_hash: _ph, ...safeUser } = updated;
    sendSuccess(res, safeUser, 'Profile updated');
  } catch (err) {
    next(err);
  }
});

customerRouter.get('/addresses', async (req, res, next) => {
  try {
    const addresses = await repo.listSavedAddresses(req.user!.id);
    sendSuccess(res, addresses);
  } catch (err) {
    next(err);
  }
});

const addressSchema = z.object({
  label: z.string().min(1).max(50),
  address_text: z.string().min(3),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100).default('Maharashtra'),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

customerRouter.post('/addresses', validateBody(addressSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof addressSchema>;
    const created = await repo.createSavedAddress({
      user_id: req.user!.id,
      label: body.label,
      address_text: body.address_text,
      city: body.city,
      state: body.state,
      lat: body.lat,
      lng: body.lng,
    });
    sendSuccess(res, created, 'Saved address created', 201);
  } catch (err) {
    next(err);
  }
});

customerRouter.delete('/addresses/:addressId', async (req, res, next) => {
  try {
    const deleted = await repo.deleteSavedAddress(req.user!.id, req.params.addressId);
    if (!deleted) throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Saved address not found');
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

const travelRequestSchema = z.object({
  origin_city: z.string().min(2),
  destination_city: z.string().min(2),
  travel_date: z.string().min(8),
  travel_time: z.string().min(4),
  passengers: z.preprocess(v => Number(v) || 1, z.number().int().positive().default(1)),
  bags: z.preprocess(v => Number(v) || 0, z.number().int().min(0).default(0)),
  luggage_bags: z.preprocess(v => Number(v) || 0, z.number().int().min(0).optional()),
  vehicle_category: z.string().optional().nullable(),
  requirement_type: z.enum(['passenger', 'goods']).default('passenger'),
  max_budget_inr: z.preprocess(v => (v ? Number(v) : null), z.number().positive().optional().nullable()),
  pickup_landmark: z.string().max(300).optional().nullable(),
  drop_landmark: z.string().max(300).optional().nullable(),
  intermediate_stops: z.string().max(500).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
}).passthrough();

async function handleCreateTravelRequest(req: any, res: any, next: any) {
  try {
    const body = travelRequestSchema.parse(req.body);
    const created = await repo.createCustomerTravelRequest({
      customer_id: req.user!.id,
      ...body,
    });
    sendSuccess(res, created, 'Travel request published successfully', 201);
  } catch (err) {
    next(err);
  }
}

async function handleListTravelRequests(req: any, res: any, next: any) {
  try {
    const list = await repo.listCustomerTravelRequests({ customerId: req.user!.id });
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
}

// Support all route aliases for bulletproof route matching
customerRouter.post(['/travel-requests', '/travel-request', '/customers/travel-requests', '/customer-travel-requests', '/'], handleCreateTravelRequest);
customerRouter.get(['/travel-requests', '/travel-request', '/customers/travel-requests', '/customer-travel-requests', '/'], handleListTravelRequests);

customerRouter.get(['/travel-requests/:requestId/offers', '/customers/travel-requests/:requestId/offers'], async (req, res, next) => {
  try {
    const offers = await repo.listDriverOffersForRequest(String(req.params.requestId));
    sendSuccess(res, offers);
  } catch (err) {
    next(err);
  }
});

customerRouter.post(['/travel-requests/:requestId/offers/:offerId/respond', '/customers/travel-requests/:requestId/offers/:offerId/respond'], async (req, res, next) => {
  try {
    const action = req.body?.action;
    if (action !== 'accept' && action !== 'reject') {
      throw new AppError(400, 'INVALID_ACTION', "action must be 'accept' or 'reject'");
    }
    const updated = await repo.updateDriverOfferStatus(
      String(req.params.offerId),
      action === 'accept' ? 'accepted' : 'rejected'
    );
    sendSuccess(res, { offer: updated }, `Offer ${action}ed successfully`);
  } catch (err) {
    next(err);
  }
});
