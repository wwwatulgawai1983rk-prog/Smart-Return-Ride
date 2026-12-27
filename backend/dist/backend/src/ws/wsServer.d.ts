import { Server as HttpServer } from 'http';
declare class RealtimeWsHub {
    private wss;
    private clients;
    attach(server: HttpServer): void;
    private handleMessage;
    broadcastLocation(loc: {
        trip_id: string;
        trip_type: 'passenger' | 'goods';
        driver_id: string;
        lat: number;
        lng: number;
        heading_deg: number;
        speed_kmph: number;
        recorded_at: string;
    }): number;
    broadcastTrackingStopped(tripId: string, reason: 'trip_completed' | 'trip_cancelled' | 'driver_stopped'): void;
    broadcastAll(event: string, data: unknown): void;
    emitToUsers(userIds: string[], event: string, data: unknown): void;
}
export declare const wsHub: RealtimeWsHub;
export {};
