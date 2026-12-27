import { LatLng, encodePolyline } from '../../../../google_maps/polyline';
import { GoodsTrip, IntermediateStop, PassengerTrip } from '../../types/domain';
export type MatchType = 'exact_corridor' | 'intermediate_segment' | 'minor_detour';
export interface RouteMatchMetrics {
    match_type: MatchType;
    match_score_pct: number;
    route_overlap_pct: number;
    additional_distance_km: number;
    pickup_deviation_km: number;
    drop_deviation_km: number;
    segment_distance_km: number;
    estimated_eta_mins: number;
    estimated_pickup_time: string;
    estimated_drop_time: string;
    matched_pickup_stop: string | null;
    matched_drop_stop: string | null;
}
export interface RouteSearchPoints {
    pickup: LatLng;
    drop: LatLng;
    pickupCity?: string;
    dropCity?: string;
    maxDeviationKm?: number;
    minOverlapPct?: number;
}
export declare function evaluateRouteCompatibility(trip: {
    origin_city: string;
    origin_lat: number;
    origin_lng: number;
    destination_city: string;
    destination_lat: number;
    destination_lng: number;
    intermediate_stops: IntermediateStop[];
    route_polyline: string;
    road_distance_km: number;
    estimated_duration_mins: number;
    departure_time: string;
    pickup_drop_flexibility: string;
}, query: RouteSearchPoints): RouteMatchMetrics | null;
export declare function matchPassengerTrips(trips: PassengerTrip[], query: RouteSearchPoints & {
    passengers?: number;
    maxBudgetInr?: number;
    journeyDate?: string;
}): Array<{
    trip: PassengerTrip;
    matching: RouteMatchMetrics;
}>;
export declare function matchGoodsTrips(trips: GoodsTrip[], query: RouteSearchPoints & {
    weightKg?: number;
    maxBudgetInr?: number;
    journeyDate?: string;
}): Array<{
    trip: GoodsTrip;
    matching: RouteMatchMetrics;
    estimatedPriceInr: number;
}>;
export { encodePolyline };
