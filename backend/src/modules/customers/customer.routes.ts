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
