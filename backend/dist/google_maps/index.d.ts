import { LatLng } from './polyline';
export * from './polyline';
export * from './roadCorridors';
export interface RouteComputeInput {
    origin: LatLng;
    destination: LatLng;
    intermediates?: LatLng[];
    travelMode?: 'DRIVE' | 'TWO_WHEELER';
}
export interface RouteComputeResult {
    distanceKm: number;
    durationMinutes: number;
    encodedPolyline: string;
    polylinePoints: LatLng[];
    viaHighways: string[];
    source: 'google_routes_api' | 'dev-fallback';
    isFallback: boolean;
    warning?: string;
}
export interface PlaceSuggestion {
    placeId: string;
    description: string;
    mainText: string;
    secondaryText: string;
    lat?: number;
    lng?: number;
    source: 'google_places_api' | 'dev-fallback';
}
export interface PlaceDetailResult {
    placeId: string;
    name: string;
    formattedAddress: string;
    city?: string;
    lat: number;
    lng: number;
    source: 'google_places_api' | 'dev-fallback';
}
export interface DistanceMatrixEntry {
    originIndex: number;
    destinationIndex: number;
    distanceKm: number;
    durationMinutes: number;
    status: 'OK' | 'ZERO_RESULTS';
    source: 'google_distance_matrix_api' | 'dev-fallback';
}
export declare function isConfiguredMapsKey(apiKey?: string): boolean;
export declare class GoogleMapsService {
    private readonly apiKey;
    private readonly nodeEnv;
    constructor(options?: {
        apiKey?: string;
        nodeEnv?: string;
    });
    get hasValidApiKey(): boolean;
    private assertCanFallback;
    /**
     * Computes real road route distance, duration, and encoded polyline using Google Routes API v2,
     * or deterministic road-corridor graph fallback in non-production environments when key is a placeholder.
     */
    computeRoute(input: RouteComputeInput): Promise<RouteComputeResult>;
    /**
     * Google Places Autocomplete proxy (v1 API) with dev-fallback for Maharashtra & India corridors.
     */
    autocompletePlaces(input: string, options?: {
        sessionToken?: string;
        countryCode?: string;
    }): Promise<{
        suggestions: PlaceSuggestion[];
        source: 'google_places_api' | 'dev-fallback';
        isFallback: boolean;
    }>;
    getPlaceDetails(placeId: string): Promise<PlaceDetailResult>;
    /**
     * Google Distance Matrix / Road Distance Calculator (never raw straight-line).
     */
    calculateDistanceMatrix(origins: LatLng[], destinations: LatLng[]): Promise<{
        entries: DistanceMatrixEntry[];
        source: 'google_distance_matrix_api' | 'dev-fallback';
        isFallback: boolean;
    }>;
    decodePolyline(encoded: string): LatLng[];
    encodePolyline(points: LatLng[]): string;
    polylineLengthKm(points: LatLng[]): number;
    projectPointOntoPolyline(point: LatLng, polyline: LatLng[]): import("./polyline").PolylineProjection;
}
