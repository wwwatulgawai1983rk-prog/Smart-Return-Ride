import { IncomingMessage } from 'http';
import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { WebSocket, WebSocketServer } from 'ws';
import { ENV } from '../config/env';
import { repo } from '../db/repository';
import { AuthTokenPayload } from '../middleware/auth';
import { UserRole } from '../types/domain';

interface ClientMeta {
  userId: string;
  role: UserRole;
  subscribedBookings: Set<string>;
  subscribedTrips: Set<string>;
  isAdminMap: boolean;
}

class RealtimeWsHub {
  private wss: WebSocketServer | null = null;
  private clients = new Map<WebSocket, ClientMeta>();

  attach(server: HttpServer): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', async (ws: WebSocket, req: IncomingMessage) => {
      try {
        const url = new URL(req.url ?? '/ws', 'http://localhost');
        const token = url.searchParams.get('token');
        if (!token) {
          ws.send(JSON.stringify({ event: 'error', data: { code: 'UNAUTHORIZED', message: 'Token required' } }));
          ws.close(1008, 'Unauthorized');
          return;
        }
        const decoded = jwt.verify(token, ENV.JWT_SECRET) as AuthTokenPayload;
        const user = await repo.findUserById(decoded.sub);
        if (!user || user.is_blocked) {
          ws.close(1008, 'Forbidden');
          return;
        }

        const meta: ClientMeta = {
          userId: user.id,
          role: user.role,
          subscribedBookings: new Set(),
          subscribedTrips: new Set(),
          isAdminMap: false,
        };
        this.clients.set(ws, meta);

        ws.send(
          JSON.stringify({
            event: 'connected',
            data: { user_id: user.id, role: user.role },
          })
        );

        ws.on('message', raw => {
          void this.handleMessage(ws, meta, raw.toString());
        });

        ws.on('close', () => {
          this.clients.delete(ws);
        });
      } catch {
        ws.close(1008, 'Invalid token');
      }
    });
  }

  private async handleMessage(ws: WebSocket, meta: ClientMeta, rawText: string): Promise<void> {
    let parsed: { event?: string; data?: Record<string, unknown> };
    try {
      parsed = JSON.parse(rawText);
    } catch {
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
      const booking = await repo.findBookingById(bookingId);
      if (
        !booking ||
        (meta.role !== 'admin' && booking.customer_id !== meta.userId && booking.driver_id !== meta.userId)
      ) {
        ws.send(
          JSON.stringify({
            event: 'error',
            data: { code: 'TRACKING_FORBIDDEN', message: 'Not authorized to track this booking' },
          })
        );
        return;
      }
      if (!['accepted', 'confirmed', 'ongoing'].includes(booking.status)) {
        ws.send(
          JSON.stringify({
            event: 'error',
            data: { code: 'TRACKING_FORBIDDEN', message: 'Tracking is only active during confirmed/ongoing trips' },
          })
        );
        return;
      }
      meta.subscribedBookings.add(booking.id);
      const tripId = booking.passenger_trip_id ?? booking.goods_trip_id;
      if (tripId) meta.subscribedTrips.add(tripId);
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
      if (!tripId || Number.isNaN(lat) || Number.isNaN(lng)) return;

      const trip =
        tripType === 'passenger'
          ? await repo.findPassengerTripById(tripId)
          : await repo.findGoodsTripById(tripId);
      if (!trip || trip.driver_id !== meta.userId || !['active', 'ongoing'].includes(trip.status)) {
        return;
      }

      const loc = await repo.recordLiveLocation({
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
      if (!bookingId || !message) return;
      const booking = await repo.findBookingById(bookingId);
      if (
        !booking ||
        (meta.role !== 'admin' && booking.customer_id !== meta.userId && booking.driver_id !== meta.userId)
      ) {
        return;
      }
      const created = await repo.createChatMessage({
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

  broadcastLocation(loc: {
    trip_id: string;
    trip_type: 'passenger' | 'goods';
    driver_id: string;
    lat: number;
    lng: number;
    heading_deg: number;
    speed_kmph: number;
    recorded_at: string;
  }): number {
    let sent = 0;
    const payload = JSON.stringify({ event: 'location:broadcast', data: loc });
    for (const [ws, meta] of this.clients.entries()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (meta.isAdminMap || meta.subscribedTrips.has(loc.trip_id)) {
        ws.send(payload);
        sent += 1;
      }
    }
    return sent;
  }

  broadcastTrackingStopped(tripId: string, reason: 'trip_completed' | 'trip_cancelled' | 'driver_stopped'): void {
    const payload = JSON.stringify({
      event: 'tracking:stopped',
      data: { trip_id: tripId, reason },
    });
    for (const [ws, meta] of this.clients.entries()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (meta.isAdminMap || meta.subscribedTrips.has(tripId)) {
        ws.send(payload);
        meta.subscribedTrips.delete(tripId);
      }
    }
  }

  broadcastAll(event: string, data: unknown): void {
    const payload = JSON.stringify({ event, data });
    for (const [ws] of this.clients.entries()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }

  emitToUsers(userIds: string[], event: string, data: unknown): void {
    const target = new Set(userIds);
    const payload = JSON.stringify({ event, data });
    for (const [ws, meta] of this.clients.entries()) {
      if (ws.readyState === WebSocket.OPEN && target.has(meta.userId)) {
        ws.send(payload);
      }
    }
  }
}

export const wsHub = new RealtimeWsHub();
