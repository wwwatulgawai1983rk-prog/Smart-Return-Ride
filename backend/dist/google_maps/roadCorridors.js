"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROAD_EDGES = exports.MAHARASHTRA_ROAD_NODES = void 0;
exports.findNearestRoadNode = findNearestRoadNode;
exports.searchRoadNodes = searchRoadNodes;
exports.findCorridorShortestPath = findCorridorShortestPath;
const polyline_1 = require("./polyline");
exports.MAHARASHTRA_ROAD_NODES = [
    {
        id: 'pune',
        name: 'Pune (Swargate / Shivajinagar)',
        city: 'Pune',
        state: 'Maharashtra',
        lat: 18.5204,
        lng: 73.8567,
        aliases: ['pune', 'poona', 'swargate', 'shivajinagar', 'wagholi'],
    },
    {
        id: 'shirur',
        name: 'Shirur',
        city: 'Shirur',
        state: 'Maharashtra',
        lat: 18.8266,
        lng: 74.3752,
        aliases: ['shirur', 'ranjangaon'],
    },
    {
        id: 'ahmednagar',
        name: 'Ahmednagar (Ahilyanagar)',
        city: 'Ahmednagar',
        state: 'Maharashtra',
        lat: 19.0948,
        lng: 74.748,
        aliases: ['ahmednagar', 'ahilyanagar', 'nagar'],
    },
    {
        id: 'nevasa',
        name: 'Nevasa Phata',
        city: 'Nevasa',
        state: 'Maharashtra',
        lat: 19.5522,
        lng: 74.9261,
        aliases: ['nevasa', 'nevasa phata'],
    },
    {
        id: 'sambhajinagar',
        name: 'Chhatrapati Sambhajinagar (Aurangabad)',
        city: 'Chhatrapati Sambhajinagar',
        state: 'Maharashtra',
        lat: 19.8762,
        lng: 75.3433,
        aliases: ['sambhajinagar', 'chhatrapati sambhajinagar', 'aurangabad', 'cidco'],
    },
    {
        id: 'jalna',
        name: 'Jalna',
        city: 'Jalna',
        state: 'Maharashtra',
        lat: 19.8347,
        lng: 75.8816,
        aliases: ['jalna', 'jalna midc'],
    },
    {
        id: 'lonavala',
        name: 'Lonavala',
        city: 'Lonavala',
        state: 'Maharashtra',
        lat: 18.7557,
        lng: 73.4091,
        aliases: ['lonavala', 'khandala'],
    },
    {
        id: 'navi_mumbai',
        name: 'Navi Mumbai (Vashi)',
        city: 'Navi Mumbai',
        state: 'Maharashtra',
        lat: 19.0771,
        lng: 72.9986,
        aliases: ['navi mumbai', 'vashi', 'panvel', 'kalamboli'],
    },
    {
        id: 'mumbai',
        name: 'Mumbai (Dadar / Bhiwandi)',
        city: 'Mumbai',
        state: 'Maharashtra',
        lat: 19.076,
        lng: 72.8777,
        aliases: ['mumbai', 'dadar', 'andheri', 'thane', 'bhiwandi'],
    },
    {
        id: 'sangamner',
        name: 'Sangamner',
        city: 'Sangamner',
        state: 'Maharashtra',
        lat: 19.5761,
        lng: 74.207,
        aliases: ['sangamner', 'narayangaon', 'manchar'],
    },
    {
        id: 'nashik',
        name: 'Nashik',
        city: 'Nashik',
        state: 'Maharashtra',
        lat: 19.9975,
        lng: 73.7898,
        aliases: ['nashik', 'nasik', 'sinnar'],
    },
    {
        id: 'satara',
        name: 'Satara',
        city: 'Satara',
        state: 'Maharashtra',
        lat: 17.6805,
        lng: 74.0183,
        aliases: ['satara'],
    },
    {
        id: 'kolhapur',
        name: 'Kolhapur',
        city: 'Kolhapur',
        state: 'Maharashtra',
        lat: 16.705,
        lng: 74.2433,
        aliases: ['kolhapur', 'karad'],
    },
    {
        id: 'solapur',
        name: 'Solapur',
        city: 'Solapur',
        state: 'Maharashtra',
        lat: 17.6599,
        lng: 75.9064,
        aliases: ['solapur', 'indapur'],
    },
    {
        id: 'nagpur',
        name: 'Nagpur',
        city: 'Nagpur',
        state: 'Maharashtra',
        lat: 21.1458,
        lng: 79.0882,
        aliases: ['nagpur'],
    },
];
// Bidirectional road corridor graph with real highway road distances & realistic drive times
const DIRECTED_EDGES = [
    // NH-753F / SH-60 Pune -> Ahmednagar -> Sambhajinagar -> Jalna
    { from: 'pune', to: 'shirur', roadDistanceKm: 67, durationMinutes: 80, highway: 'NH-753F' },
    { from: 'shirur', to: 'ahmednagar', roadDistanceKm: 56, durationMinutes: 65, highway: 'NH-753F' },
    { from: 'ahmednagar', to: 'nevasa', roadDistanceKm: 58, durationMinutes: 65, highway: 'SH-60' },
    { from: 'nevasa', to: 'sambhajinagar', roadDistanceKm: 57, durationMinutes: 65, highway: 'NH-753F' },
    { from: 'sambhajinagar', to: 'jalna', roadDistanceKm: 63, durationMinutes: 75, highway: 'NH-753A' },
    // Mumbai - Pune Expressway
    { from: 'pune', to: 'lonavala', roadDistanceKm: 67, durationMinutes: 70, highway: 'Mumbai-Pune Expy' },
    { from: 'lonavala', to: 'navi_mumbai', roadDistanceKm: 64, durationMinutes: 65, highway: 'Mumbai-Pune Expy' },
    { from: 'navi_mumbai', to: 'mumbai', roadDistanceKm: 23, durationMinutes: 35, highway: 'Sion-Panvel Expy' },
    // Pune - Nashik NH-60
    { from: 'pune', to: 'sangamner', roadDistanceKm: 141, durationMinutes: 165, highway: 'NH-60' },
    { from: 'sangamner', to: 'nashik', roadDistanceKm: 72, durationMinutes: 85, highway: 'NH-60' },
    // Pune - Satara - Kolhapur NH-48
    { from: 'pune', to: 'satara', roadDistanceKm: 112, durationMinutes: 120, highway: 'NH-48' },
    { from: 'satara', to: 'kolhapur', roadDistanceKm: 122, durationMinutes: 130, highway: 'NH-48' },
    // Pune - Solapur NH-65
    { from: 'pune', to: 'solapur', roadDistanceKm: 252, durationMinutes: 270, highway: 'NH-65' },
    // Jalna - Nagpur Samruddhi Mahamarg
    { from: 'jalna', to: 'nagpur', roadDistanceKm: 412, durationMinutes: 300, highway: 'Samruddhi Mahamarg' },
    // Nashik - Sambhajinagar Samruddhi
    { from: 'nashik', to: 'sambhajinagar', roadDistanceKm: 185, durationMinutes: 160, highway: 'Samruddhi Mahamarg' },
];
exports.ROAD_EDGES = [
    ...DIRECTED_EDGES,
    ...DIRECTED_EDGES.map((e) => ({
        from: e.to,
        to: e.from,
        roadDistanceKm: e.roadDistanceKm,
        durationMinutes: e.durationMinutes,
        highway: e.highway,
    })),
];
function findNearestRoadNode(point, maxSnapKm = 35) {
    let best = null;
    let bestDistKm = Number.POSITIVE_INFINITY;
    for (const node of exports.MAHARASHTRA_ROAD_NODES) {
        const distKm = (0, polyline_1.geodesicMeters)(point, { lat: node.lat, lng: node.lng }) / 1000;
        if (distKm < bestDistKm) {
            bestDistKm = distKm;
            best = node;
        }
    }
    return best && bestDistKm <= maxSnapKm ? best : null;
}
function searchRoadNodes(query) {
    const q = query.trim().toLowerCase();
    if (!q)
        return exports.MAHARASHTRA_ROAD_NODES.slice(0, 8);
    return exports.MAHARASHTRA_ROAD_NODES.filter((n) => n.name.toLowerCase().includes(q) ||
        n.city.toLowerCase().includes(q) ||
        n.aliases.some((a) => a.includes(q)));
}
/**
 * Shortest road path along the highway graph using Dijkstra's algorithm.
 * Returns ordered road nodes, road distance km, duration minutes, and road polyline.
 */
function findCorridorShortestPath(origin, destination, intermediates = []) {
    const allPoints = [origin, ...intermediates, destination];
    let totalDistanceKm = 0;
    let totalDurationMinutes = 0;
    const polylinePoints = [];
    const viaHighways = new Set();
    let usedCorridorGraph = true;
    for (let i = 0; i < allPoints.length - 1; i++) {
        const segOrigin = allPoints[i];
        const segDest = allPoints[i + 1];
        const startNode = findNearestRoadNode(segOrigin);
        const endNode = findNearestRoadNode(segDest);
        if (startNode && endNode && startNode.id !== endNode.id) {
            const path = dijkstraNodes(startNode.id, endNode.id);
            if (path) {
                const startSnapKm = ((0, polyline_1.geodesicMeters)(segOrigin, { lat: startNode.lat, lng: startNode.lng }) / 1000) * 1.24;
                const endSnapKm = ((0, polyline_1.geodesicMeters)(segDest, { lat: endNode.lat, lng: endNode.lng }) / 1000) * 1.24;
                totalDistanceKm += startSnapKm + path.distanceKm + endSnapKm;
                totalDurationMinutes +=
                    Math.round((startSnapKm / 40) * 60) +
                        path.durationMinutes +
                        Math.round((endSnapKm / 40) * 60);
                if (polylinePoints.length === 0) {
                    polylinePoints.push(segOrigin);
                }
                for (const node of path.nodes) {
                    const last = polylinePoints[polylinePoints.length - 1];
                    if (!last || Math.abs(last.lat - node.lat) > 0.0001 || Math.abs(last.lng - node.lng) > 0.0001) {
                        polylinePoints.push({ lat: node.lat, lng: node.lng });
                    }
                }
                polylinePoints.push(segDest);
                path.highways.forEach((h) => viaHighways.add(h));
                continue;
            }
        }
        // Road-network tortuosity fallback ONLY if points are outside mapped Maharashtra corridors
        usedCorridorGraph = false;
        const rawKm = (0, polyline_1.geodesicMeters)(segOrigin, segDest) / 1000;
        const estimatedRoadKm = Math.max(1, rawKm * 1.28);
        totalDistanceKm += estimatedRoadKm;
        totalDurationMinutes += Math.max(5, Math.round((estimatedRoadKm / 50) * 60));
        if (polylinePoints.length === 0)
            polylinePoints.push(segOrigin);
        // Interpolate intermediate road-corridor points so projection/segment matching works cleanly
        const steps = Math.max(4, Math.min(20, Math.ceil(estimatedRoadKm / 15)));
        for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            polylinePoints.push({
                lat: Number((segOrigin.lat + t * (segDest.lat - segOrigin.lat)).toFixed(6)),
                lng: Number((segOrigin.lng + t * (segDest.lng - segOrigin.lng)).toFixed(6)),
            });
        }
    }
    return {
        distanceKm: Number(totalDistanceKm.toFixed(2)),
        durationMinutes: Math.max(1, Math.round(totalDurationMinutes)),
        polylinePoints,
        encodedPolyline: (0, polyline_1.encodePolyline)(polylinePoints),
        viaHighways: Array.from(viaHighways),
        usedCorridorGraph,
    };
}
function dijkstraNodes(startId, endId) {
    const dist = new Map();
    const dur = new Map();
    const prev = new Map();
    const unvisited = new Set(exports.MAHARASHTRA_ROAD_NODES.map((n) => n.id));
    for (const id of unvisited) {
        dist.set(id, Number.POSITIVE_INFINITY);
        dur.set(id, Number.POSITIVE_INFINITY);
        prev.set(id, null);
    }
    dist.set(startId, 0);
    dur.set(startId, 0);
    while (unvisited.size > 0) {
        let current = null;
        let minD = Number.POSITIVE_INFINITY;
        for (const id of unvisited) {
            const d = dist.get(id);
            if (d < minD) {
                minD = d;
                current = id;
            }
        }
        if (!current || minD === Number.POSITIVE_INFINITY)
            break;
        if (current === endId)
            break;
        unvisited.delete(current);
        for (const edge of exports.ROAD_EDGES) {
            if (edge.from !== current || !unvisited.has(edge.to))
                continue;
            const alt = minD + edge.roadDistanceKm;
            if (alt < (dist.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
                dist.set(edge.to, alt);
                dur.set(edge.to, (dur.get(current) ?? 0) + edge.durationMinutes);
                prev.set(edge.to, { nodeId: current, highway: edge.highway });
            }
        }
    }
    const finalDist = dist.get(endId);
    if (finalDist === undefined || finalDist === Number.POSITIVE_INFINITY)
        return null;
    const nodePath = [];
    const highways = [];
    let curr = endId;
    while (curr) {
        const node = exports.MAHARASHTRA_ROAD_NODES.find((n) => n.id === curr);
        if (node)
            nodePath.unshift(node);
        const p = prev.get(curr);
        if (p) {
            highways.unshift(p.highway);
            curr = p.nodeId;
        }
        else {
            curr = null;
        }
    }
    return {
        nodes: nodePath,
        distanceKm: finalDist,
        durationMinutes: dur.get(endId) ?? Math.round(finalDist * 1.15),
        highways,
    };
}
//# sourceMappingURL=roadCorridors.js.map