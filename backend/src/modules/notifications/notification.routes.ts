import { Router } from 'express';
import { AppError, sendSuccess } from '../../common/http';
import { repo } from '../../db/repository';
import { authenticate } from '../../middleware/auth';

export const notificationRouter = Router();
notificationRouter.use(authenticate);

notificationRouter.get('/', async (req, res, next) => {
  try {
    const unreadOnly = req.query.unread_only === 'true';
    const notifications = await repo.listNotifications(req.user!.id, unreadOnly);
    sendSuccess(res, notifications);
  } catch (err) {
    next(err);
  }
});

notificationRouter.patch('/:id/read', async (req, res, next) => {
  try {
    const updated = await repo.markNotificationRead(req.params.id, req.user!.id);
    if (!updated) throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
    sendSuccess(res, { notification: updated });
  } catch (err) {
    next(err);
  }
});

notificationRouter.post('/read-all', async (req, res, next) => {
  try {
    const count = await repo.markAllNotificationsRead(req.user!.id);
    sendSuccess(res, { updated_count: count });
  } catch (err) {
    next(err);
  }
});
