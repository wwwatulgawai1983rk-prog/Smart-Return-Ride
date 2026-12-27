export interface LatLng {
    lat: number;
    lng: number;
}
/**
 * Decodes a Google Encoded Polyline string into an array of LatLng coordinates.
 */
export declare function decodePolyline(encoded: string): LatLng[];
/**
 * Encodes an array of LatLng coordinates into a Google Encoded Polyline string.
 */
export declare function encodePolyline(points: LatLng[]): string;
/**
 * Great-circle geodesic distance in km between two WGS84 points.
 * Used internally ONLY for snapping GPS coordinates to road polyline vertices
 * and measuring perpendicular corridor deviation (never returned as road distance).
 */
export declare function geodesicMeters(a: LatLng, b: LatLng): number;
export interface PolylineProjection {
    closestIndex: number;
    distanceFromRouteKm: number;
    cumulativeRoadKm: number;
    totalRoadKm: number;
}
/**
 * Sums the road-polyline distance along sequential road vertices (in km).
 */
export declare function polylineLengthKm(points: LatLng[]): number;
/**
 * Projects a GPS point onto an ordered road polyline and returns:
 * - closest segment/vertex index
 * - perpendicular deviation distance in km
 * - cumulative road distance along the polyline up to that point
 */
export declare function projectPointOntoPolyline(point: LatLng, polyline: LatLng[]): PolylineProjection;
