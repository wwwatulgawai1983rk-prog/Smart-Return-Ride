"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.wsHub = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const ws_1 = require("ws");
const env_1 = require("../config/env");
const repository_1 = require("../db/repository");
class RealtimeWsHub {
    wss = null;
    clients = new Map();
    attach(server) {
        this.wss = new ws_1.WebSocketServer({ server, path: '/ws' });
        this.wss.on('connection', async (ws, req) => {
            try {
                const url = new URL(req.url ?? '/ws', 'http://localhost');
                const token = url.searchParams.get('token');
                if (!token) {
                    ws.send(JSON.stringify({ event: 'error', data: { code: 'UNAUTHORIZED', message: 'Token required' } }));
                    ws.close(1008, 'Unauthorized');
                    return;
                }
                const decoded = jsonwebtoken_1.default.verify(token, env_1.ENV.JWT_SECRET);
                const user = await repository_1.repo.findUserById(decoded.sub);
                if (!user || user.is_blocked) {
                    ws.close(1008, 'Forbidden');
                    return;
                }
                const meta = {
                    userId: user.id,
                    role: user.role,
                    subscribedBookings: new Set(),
                    subscribedTrips: new Set(),
                    isAdminMap: false,
                };
                this.clients.set(ws, meta);
                ws.send(JSON.stringify({
                    event: 'connected',
                    data: { user_id: user.id, role: user.role },
                }));
                ws.on('message', raw => {
                    void this.handleMessage(ws, meta, raw.toString());
                });
                ws.on('close', () => {
                    this.clients.delete(ws);
                });
            }
            catch {
                ws.close(1008, 'Invalid token');
            }
        });
    }
    async handleMessage(ws, meta, rawText) {
        let parsed;
        try {
            parsed = JSON.parse(rawText);
        }
        catch {
            ws.send(JSON.stringify({ event: 'error', data: { code: 'BAD_JSON', message: 'Invalid JSON payload' } }));
            return;
        }
        const event = parsed.event;
        const data = parsed.data ?? {};
        if (event === 'ping') {
            ws.send(JSON.stringify({ event: 'pong', data: { ts: Date.now() } }));
            return;
        }
        if (event === 'admin:subscribe_map') {
            if (meta.role !== 'admin') {
                ws.send(JSON.stringify({ event: 'error', data: { code: 'FORBIDDEN', message: 'Admin only' } }));
                return;
            }
            meta.isAdminMap = true;
            return;
        }
        if (event === 'tracking:subscribe') {
            const bookingId = String(data.booking_id ?? '');
            const booking = await repository_1.repo.findBookingById(bookingId);
            if (!booking ||
                (meta.role !== 'admin' && booking.customer_id !== meta.userId && booking.driver_id !== meta.userId)) {
                ws.send(JSON.stringify({
                    event: 'error',
                    data: { code: 'TRACKING_FORBIDDEN', message: 'Not authorized to track this booking' },
                }));
                return;
            }
            if (!['accepted', 'confirmed', 'ongoing'].includes(booking.status)) {
                ws.send(JSON.stringify({
                    event: 'error',
                    data: { code: 'TRACKING_FORBIDDEN', message: 'Tracking is only active during confirmed/ongoing trips' },
                }));
                return;
            }
            meta.subscribedBookings.add(booking.id);
            const tripId = booking.passenger_trip_id ?? booking.goods_trip_id;
            if (tripId)
                meta.subscribedTrips.add(tripId);
            return;
        }
        if (event === 'tracking:unsubscribe') {
            const bookingId = String(data.booking_id ?? '');
            meta.subscribedBookings.delete(bookingId);
            return;
        }
        if (event === 'location:update' && meta.role === 'driver') {
            const tripType = data.trip_type === 'goods' ? 'goods' : 'passenger';
            const tripId = String(data.trip_id ?? '');
            const lat = Number(data.lat);
            const lng = Number(data.lng);
            if (!tripId || Number.isNaN(lat) || Number.isNaN(lng))
                return;
            const trip = tripType === 'passenger'
                ? await repository_1.repo.findPassengerTripById(tripId)
                : await repository_1.repo.findGoodsTripById(tripId);
            if (!trip || trip.driver_id !== meta.userId || !['active', 'ongoing'].includes(trip.status)) {
                return;
            }
            const loc = await repository_1.repo.recordLiveLocation({
                driver_id: meta.userId,
                trip_type: tripType,
                trip_id: tripId,
                lat,
                lng,
                heading_deg: Number(data.heading_deg ?? 0),
                speed_kmph: Number(data.speed_kmph ?? 0),
                accuracy_m: data.accuracy_m !== undefined ? Number(data.accuracy_m) : null,
                is_sharing: true,
            });
            this.broadcastLocation(loc);
            return;
        }
        if (event === 'chat:send') {
            const bookingId = String(data.booking_id ?? '');
            const message = String(data.message ?? '').trim();
            if (!bookingId || !message)
                return;
            const booking = await repository_1.repo.findBookingById(bookingId);
            if (!booking ||
                (meta.role !== 'admin' && booking.customer_id !== meta.userId && booking.driver_id !== meta.userId)) {
                return;
            }
            const created = await repository_1.repo.createChatMessage({
                booking_id: booking.id,
                sender_id: meta.userId,
                sender_role: meta.role,
                message,
                message_type: 'text',
            });
            this.emitToUsers([booking.customer_id, booking.driver_id], 'chat:message', {
                booking_id: booking.id,
                message: created,
            });
        }
    }
    broadcastLocation(loc) {
        let sent = 0;
        const payload = JSON.stringify({ event: 'location:broadcast', data: loc });
        for (const [ws, meta] of this.clients.entries()) {
            if (ws.readyState !== ws_1.WebSocket.OPEN)
                continue;
            if (meta.isAdminMap || meta.subscribedTrips.has(loc.trip_id)) {
                ws.send(payload);
                sent += 1;
            }
        }
        return sent;
    }
    broadcastTrackingStopped(tripId, reason) {
        const payload = JSON.stringify({
            event: 'tracking:stopped',
            data: { trip_id: tripId, reason },
        });
        for (const [ws, meta] of this.clients.entries()) {
            if (ws.readyState !== ws_1.WebSocket.OPEN)
                continue;
            if (meta.isAdminMap || meta.subscribedTrips.has(tripId)) {
                ws.send(payload);
                meta.subscribedTrips.delete(tripId);
            }
        }
    }
    broadcastAll(event, data) {
        const payload = JSON.stringify({ event, data });
        for (const [ws] of this.clients.entries()) {
            if (ws.readyState === ws_1.WebSocket.OPEN) {
                ws.send(payload);
            }
        }
    }
    emitToUsers(userIds, event, data) {
        const target = new Set(userIds);
        const payload = JSON.stringify({ event, data });
        for (const [ws, meta] of this.clients.entries()) {
            if (ws.readyState === ws_1.WebSocket.OPEN && target.has(meta.userId)) {
                ws.send(payload);
            }
        }
    }
}
exports.wsHub = new RealtimeWsHub();
//# sourceMappingURL=wsServer.js.map