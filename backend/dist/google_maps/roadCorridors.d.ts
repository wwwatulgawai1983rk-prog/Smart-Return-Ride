import { LatLng } from './polyline';
export interface RoadNode {
    id: string;
    name: string;
    city: string;
    state: string;
    lat: number;
    lng: number;
    aliases: string[];
}
export interface RoadEdge {
    from: string;
    to: string;
    roadDistanceKm: number;
    durationMinutes: number;
    highway: string;
    waypoints?: LatLng[];
}
export declare const MAHARASHTRA_ROAD_NODES: RoadNode[];
export declare const ROAD_EDGES: RoadEdge[];
export declare function findNearestRoadNode(point: LatLng, maxSnapKm?: number): RoadNode | null;
export declare function searchRoadNodes(query: string): RoadNode[];
/**
 * Shortest road path along the highway graph using Dijkstra's algorithm.
 * Returns ordered road nodes, road distance km, duration minutes, and road polyline.
 */
export declare function findCorridorShortestPath(origin: LatLng, destination: LatLng, intermediates?: LatLng[]): {
    distanceKm: number;
    durationMinutes: number;
    polylinePoints: LatLng[];
    encodedPolyline: string;
    viaHighways: string[];
    usedCorridorGraph: boolean;
};
