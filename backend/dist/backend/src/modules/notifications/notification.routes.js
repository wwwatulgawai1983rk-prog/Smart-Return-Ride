"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notificationRouter = void 0;
const express_1 = require("express");
const http_1 = require("../../common/http");
const repository_1 = require("../../db/repository");
const auth_1 = require("../../middleware/auth");
exports.notificationRouter = (0, express_1.Router)();
exports.notificationRouter.use(auth_1.authenticate);
exports.notificationRouter.get('/', async (req, res, next) => {
    try {
        const unreadOnly = req.query.unread_only === 'true';
        const notifications = await repository_1.repo.listNotifications(req.user.id, unreadOnly);
        (0, http_1.sendSuccess)(res, notifications);
    }
    catch (err) {
        next(err);
    }
});
exports.notificationRouter.patch('/:id/read', async (req, res, next) => {
    try {
        const updated = await repository_1.repo.markNotificationRead(req.params.id, req.user.id);
        if (!updated)
            throw new http_1.AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
        (0, http_1.sendSuccess)(res, { notification: updated });
    }
    catch (err) {
        next(err);
    }
});
exports.notificationRouter.post('/read-all', async (req, res, next) => {
    try {
        const count = await repository_1.repo.markAllNotificationsRead(req.user.id);
        (0, http_1.sendSuccess)(res, { updated_count: count });
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=notification.routes.js.map