"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.decodePolyline = decodePolyline;
exports.encodePolyline = encodePolyline;
exports.geodesicMeters = geodesicMeters;
exports.polylineLengthKm = polylineLengthKm;
exports.projectPointOntoPolyline = projectPointOntoPolyline;
/**
 * Decodes a Google Encoded Polyline string into an array of LatLng coordinates.
 */
function decodePolyline(encoded) {
    const points = [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    while (index < encoded.length) {
        let shift = 0;
        let result = 0;
        let byte;
        do {
            byte = encoded.charCodeAt(index++) - 63;
            result |= (byte & 0x1f) << shift;
            shift += 5;
        } while (byte >= 0x20 && index < encoded.length);
        const deltaLat = result & 1 ? ~(result >> 1) : result >> 1;
        lat += deltaLat;
        shift = 0;
        result = 0;
        do {
            byte = encoded.charCodeAt(index++) - 63;
            result |= (byte & 0x1f) << shift;
            shift += 5;
        } while (byte >= 0x20 && index < encoded.length);
        const deltaLng = result & 1 ? ~(result >> 1) : result >> 1;
        lng += deltaLng;
        points.push({
            lat: Number((lat / 1e5).toFixed(6)),
            lng: Number((lng / 1e5).toFixed(6)),
        });
    }
    return points;
}
/**
 * Encodes an array of LatLng coordinates into a Google Encoded Polyline string.
 */
function encodePolyline(points) {
    let encoded = '';
    let prevLat = 0;
    let prevLng = 0;
    for (const point of points) {
        const latE5 = Math.round(point.lat * 1e5);
        const lngE5 = Math.round(point.lng * 1e5);
        encoded += encodeSignedNumber(latE5 - prevLat);
        encoded += encodeSignedNumber(lngE5 - prevLng);
        prevLat = latE5;
        prevLng = lngE5;
    }
    return encoded;
}
function encodeSignedNumber(num) {
    let sgnNum = num << 1;
    if (num < 0) {
        sgnNum = ~sgnNum;
    }
    let encoded = '';
    while (sgnNum >= 0x20) {
        encoded += String.fromCharCode((0x20 | (sgnNum & 0x1f)) + 63);
        sgnNum >>= 5;
    }
    encoded += String.fromCharCode(sgnNum + 63);
    return encoded;
}
/**
 * Great-circle geodesic distance in km between two WGS84 points.
 * Used internally ONLY for snapping GPS coordinates to road polyline vertices
 * and measuring perpendicular corridor deviation (never returned as road distance).
 */
function geodesicMeters(a, b) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const sinLat = Math.sin(dLat / 2);
    const sinLng = Math.sin(dLng / 2);
    const h = sinLat * sinLat +
        Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
    return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
/**
 * Sums the road-polyline distance along sequential road vertices (in km).
 */
function polylineLengthKm(points) {
    if (points.length < 2)
        return 0;
    let totalMeters = 0;
    for (let i = 1; i < points.length; i++) {
        totalMeters += geodesicMeters(points[i - 1], points[i]);
    }
    return Number((totalMeters / 1000).toFixed(2));
}
/**
 * Projects a GPS point onto an ordered road polyline and returns:
 * - closest segment/vertex index
 * - perpendicular deviation distance in km
 * - cumulative road distance along the polyline up to that point
 */
function projectPointOntoPolyline(point, polyline) {
    if (polyline.length === 0) {
        return {
            closestIndex: -1,
            distanceFromRouteKm: Number.POSITIVE_INFINITY,
            cumulativeRoadKm: 0,
            totalRoadKm: 0,
        };
    }
    if (polyline.length === 1) {
        return {
            closestIndex: 0,
            distanceFromRouteKm: Number((geodesicMeters(point, polyline[0]) / 1000).toFixed(3)),
            cumulativeRoadKm: 0,
            totalRoadKm: 0,
        };
    }
    const cumulativeMeters = [0];
    for (let i = 1; i < polyline.length; i++) {
        cumulativeMeters.push(cumulativeMeters[i - 1] + geodesicMeters(polyline[i - 1], polyline[i]));
    }
    const totalRoadKm = Number((cumulativeMeters[cumulativeMeters.length - 1] / 1000).toFixed(2));
    let bestDistanceMeters = Number.POSITIVE_INFINITY;
    let bestIndex = 0;
    let bestCumulativeMeters = 0;
    for (let i = 0; i < polyline.length - 1; i++) {
        const a = polyline[i];
        const b = polyline[i + 1];
        // Local equirectangular projection for accurate segment clamping
        const cosLat = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
        const ax = a.lng * cosLat;
        const ay = a.lat;
        const bx = b.lng * cosLat;
        const by = b.lat;
        const px = point.lng * cosLat;
        const py = point.lat;
        const dx = bx - ax;
        const dy = by - ay;
        const lenSq = dx * dx + dy * dy;
        let t = 0;
        if (lenSq > 0) {
            t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
        }
        const projPoint = {
            lat: a.lat + t * (b.lat - a.lat),
            lng: a.lng + t * (b.lng - a.lng),
        };
        const distMeters = geodesicMeters(point, projPoint);
        if (distMeters < bestDistanceMeters) {
            bestDistanceMeters = distMeters;
            bestIndex = t >= 0.5 ? i + 1 : i;
            const segLen = cumulativeMeters[i + 1] - cumulativeMeters[i];
            bestCumulativeMeters = cumulativeMeters[i] + t * segLen;
        }
    }
    return {
        closestIndex: bestIndex,
        distanceFromRouteKm: Number((bestDistanceMeters / 1000).toFixed(3)),
        cumulativeRoadKm: Number((bestCumulativeMeters / 1000).toFixed(2)),
        totalRoadKm,
    };
}
//# sourceMappingURL=polyline.js.map