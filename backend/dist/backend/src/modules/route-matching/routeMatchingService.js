"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.encodePolyline = void 0;
exports.evaluateRouteCompatibility = evaluateRouteCompatibility;
exports.matchPassengerTrips = matchPassengerTrips;
exports.matchGoodsTrips = matchGoodsTrips;
const polyline_1 = require("../../../../google_maps/polyline");
Object.defineProperty(exports, "encodePolyline", { enumerable: true, get: function () { return polyline_1.encodePolyline; } });
function buildTripPolylinePoints(trip) {
    const anchorPoints = [
        { lat: trip.origin_lat, lng: trip.origin_lng },
        ...[...trip.intermediate_stops]
            .sort((a, b) => a.order - b.order)
            .map(s => ({ lat: s.lat, lng: s.lng })),
        { lat: trip.destination_lat, lng: trip.destination_lng },
    ];
    let decoded = [];
    if (trip.route_polyline) {
        try {
            decoded = (0, polyline_1.decodePolyline)(trip.route_polyline);
        }
        catch {
            decoded = [];
        }
    }
    // Validate decoded polyline actually spans close to our origin/destination anchors.
    if (decoded.length >= 2) {
        const startDistKm = (0, polyline_1.geodesicMeters)(decoded[0], anchorPoints[0]) / 1000;
        const endDistKm = (0, polyline_1.geodesicMeters)(decoded[decoded.length - 1], anchorPoints[anchorPoints.length - 1]) / 1000;
        if (startDistKm <= 25 && endDistKm <= 25) {
            return densifyCorridor(decoded);
        }
    }
    return densifyCorridor(anchorPoints);
}
/**
 * Densifies sparse road corridor segments so point-to-polyline projection
 * accurately represents intermediate highway segments.
 */
function densifyCorridor(points, maxSegmentKm = 5) {
    if (points.length < 2)
        return points;
    const dense = [points[0]];
    for (let i = 1; i < points.length; i++) {
        const prev = points[i - 1];
        const curr = points[i];
        const segKm = (0, polyline_1.geodesicMeters)(prev, curr) / 1000;
        const steps = Math.max(1, Math.ceil(segKm / maxSegmentKm));
        for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            dense.push({
                lat: Number((prev.lat + (curr.lat - prev.lat) * t).toFixed(6)),
                lng: Number((prev.lng + (curr.lng - prev.lng) * t).toFixed(6)),
            });
        }
    }
    return dense;
}
function findNearestAnchorCity(point, trip) {
    const stops = [
        { city: trip.origin_city, lat: trip.origin_lat, lng: trip.origin_lng },
        ...trip.intermediate_stops.map(s => ({ city: s.city, lat: s.lat, lng: s.lng })),
        { city: trip.destination_city, lat: trip.destination_lat, lng: trip.destination_lng },
    ];
    let best = { city: stops[0].city, distanceKm: Infinity };
    for (const s of stops) {
        const d = (0, polyline_1.geodesicMeters)(point, { lat: s.lat, lng: s.lng }) / 1000;
        if (d < best.distanceKm) {
            best = { city: s.city, distanceKm: d };
        }
    }
    return best;
}
function evaluateRouteCompatibility(trip, query) {
    const maxDeviationDefault = query.maxDeviationKm ?? 20;
    const effectiveMaxDeviation = trip.pickup_drop_flexibility === 'exact_stops'
        ? Math.min(maxDeviationDefault, 10)
        : trip.pickup_drop_flexibility === 'doorstep_minor_detour'
            ? maxDeviationDefault * 1.25
            : maxDeviationDefault;
    const polyline = buildTripPolylinePoints(trip);
    if (polyline.length < 2)
        return null;
    const pickupProj = (0, polyline_1.projectPointOntoPolyline)(query.pickup, polyline);
    const dropProj = (0, polyline_1.projectPointOntoPolyline)(query.drop, polyline);
    // Verify road route directionality: pickup must come strictly before drop along the road corridor
    if (dropProj.cumulativeRoadKm <= pickupProj.cumulativeRoadKm) {
        return null;
    }
    // Verify pickup and drop deviations are within allowable corridor distance
    if (pickupProj.distanceFromRouteKm > effectiveMaxDeviation ||
        dropProj.distanceFromRouteKm > effectiveMaxDeviation) {
        return null;
    }
    const totalRoadKm = Math.max(1, trip.road_distance_km > 0 ? trip.road_distance_km : (0, polyline_1.polylineLengthKm)(polyline));
    const segmentDistanceKm = Number(Math.max(1, dropProj.cumulativeRoadKm - pickupProj.cumulativeRoadKm).toFixed(2));
    // Verify actual road segment is plausible (prevent degenerate tiny overlap on huge detour)
    const routeOverlapPct = Number(Math.min(100, Math.max(0, (segmentDistanceKm / totalRoadKm) * 100)).toFixed(1));
    // If pickup & drop are virtually identical (< 2 km apart on route), reject
    if (segmentDistanceKm < 2)
        return null;
    const pickupDev = Number(pickupProj.distanceFromRouteKm.toFixed(2));
    const dropDev = Number(dropProj.distanceFromRouteKm.toFixed(2));
    const additionalDistanceKm = Number((pickupDev + dropDev).toFixed(2));
    // Road detour ratio check: actual segment must not be dwarfed by huge perpendicular detours
    if (additionalDistanceKm > segmentDistanceKm * 1.5 && additionalDistanceKm > 15) {
        return null;
    }
    const minOverlap = query.minOverlapPct ?? 5;
    if (routeOverlapPct < minOverlap && pickupDev > 5 && dropDev > 5) {
        return null;
    }
    const nearestPickup = findNearestAnchorCity(query.pickup, trip);
    const nearestDrop = findNearestAnchorCity(query.drop, trip);
    let matchType = 'minor_detour';
    if (pickupDev <= 3.5 && dropDev <= 3.5) {
        const isExactEndpoints = nearestPickup.city.toLowerCase() === trip.origin_city.toLowerCase() &&
            nearestDrop.city.toLowerCase() === trip.destination_city.toLowerCase();
        matchType = isExactEndpoints || routeOverlapPct >= 85 ? 'exact_corridor' : 'intermediate_segment';
    }
    else if (pickupDev <= 10 && dropDev <= 10) {
        matchType = 'intermediate_segment';
    }
    // Scoring algorithm (0 - 100):
    // Exact corridor starts at 100, deducts for deviation, awards bonus for high overlap & stop match
    let score = 100;
    score -= Math.min(35, pickupDev * 2.0);
    score -= Math.min(35, dropDev * 2.0);
    score += Math.min(15, routeOverlapPct * 0.15);
    if (matchType === 'exact_corridor')
        score += 10;
    if (nearestPickup.distanceKm <= 5)
        score += 4;
    if (nearestDrop.distanceKm <= 5)
        score += 4;
    score = Number(Math.max(10, Math.min(100, score)).toFixed(1));
    // Compute pickup & drop ETA along the road corridor
    const depMs = new Date(trip.departure_time).getTime();
    const totalMins = Math.max(15, trip.estimated_duration_mins || Math.round((totalRoadKm / 55) * 60));
    const pickupFraction = Math.min(1, pickupProj.cumulativeRoadKm / Math.max(1, pickupProj.totalRoadKm));
    const dropFraction = Math.min(1, dropProj.cumulativeRoadKm / Math.max(1, dropProj.totalRoadKm));
    const pickupOffsetMins = Math.round(totalMins * pickupFraction);
    const dropOffsetMins = Math.round(totalMins * dropFraction);
    const estimatedEtaMins = Math.max(10, dropOffsetMins - pickupOffsetMins);
    return {
        match_type: matchType,
        match_score_pct: score,
        route_overlap_pct: routeOverlapPct,
        additional_distance_km: additionalDistanceKm,
        pickup_deviation_km: pickupDev,
        drop_deviation_km: dropDev,
        segment_distance_km: segmentDistanceKm,
        estimated_eta_mins: estimatedEtaMins,
        estimated_pickup_time: new Date(depMs + pickupOffsetMins * 60_000).toISOString(),
        estimated_drop_time: new Date(depMs + dropOffsetMins * 60_000).toISOString(),
        matched_pickup_stop: nearestPickup.distanceKm <= 15 ? nearestPickup.city : null,
        matched_drop_stop: nearestDrop.distanceKm <= 15 ? nearestDrop.city : null,
    };
}
function matchPassengerTrips(trips, query) {
    const results = [];
    const neededSeats = query.passengers ?? 1;
    for (const trip of trips) {
        if (trip.status !== 'active')
            continue;
        const freeSeats = trip.total_seats_available - trip.booked_seats_count;
        if (freeSeats < neededSeats)
            continue;
        if (query.maxBudgetInr !== undefined && trip.price_per_seat_inr > query.maxBudgetInr) {
            continue;
        }
        if (query.journeyDate) {
            const tripDate = trip.departure_time.slice(0, 10);
            if (tripDate !== query.journeyDate.slice(0, 10))
                continue;
        }
        const matching = evaluateRouteCompatibility(trip, query);
        if (!matching)
            continue;
        results.push({ trip, matching });
    }
    // Prioritize exact_corridor -> intermediate_segment -> minor_detour, then highest match_score_pct
    const tierWeight = {
        exact_corridor: 3,
        intermediate_segment: 2,
        minor_detour: 1,
    };
    return results.sort((a, b) => {
        const tierDiff = tierWeight[b.matching.match_type] - tierWeight[a.matching.match_type];
        if (tierDiff !== 0)
            return tierDiff;
        const scoreDiff = b.matching.match_score_pct - a.matching.match_score_pct;
        if (Math.abs(scoreDiff) > 0.01)
            return scoreDiff;
        return a.trip.price_per_seat_inr - b.trip.price_per_seat_inr;
    });
}
function matchGoodsTrips(trips, query) {
    const results = [];
    const reqWeight = query.weightKg ?? 0;
    for (const trip of trips) {
        if (trip.status !== 'active')
            continue;
        if (reqWeight > 0 && trip.available_capacity_kg < reqWeight)
            continue;
        if (query.journeyDate) {
            const tripDate = trip.departure_time.slice(0, 10);
            if (tripDate !== query.journeyDate.slice(0, 10))
                continue;
        }
        const matching = evaluateRouteCompatibility(trip, query);
        if (!matching)
            continue;
        // Pro-rata goods segment price based on road distance + minimum base charge
        const estimatedPriceInr = Number(Math.max(350, matching.segment_distance_km * trip.price_per_km_inr).toFixed(2));
        if (query.maxBudgetInr !== undefined && estimatedPriceInr > query.maxBudgetInr) {
            continue;
        }
        results.push({ trip, matching, estimatedPriceInr });
    }
    const tierWeight = {
        exact_corridor: 3,
        intermediate_segment: 2,
        minor_detour: 1,
    };
    return results.sort((a, b) => {
        const tierDiff = tierWeight[b.matching.match_type] - tierWeight[a.matching.match_type];
        if (tierDiff !== 0)
            return tierDiff;
        const scoreDiff = b.matching.match_score_pct - a.matching.match_score_pct;
        if (Math.abs(scoreDiff) > 0.01)
            return scoreDiff;
        return a.estimatedPriceInr - b.estimatedPriceInr;
    });
}
//# sourceMappingURL=routeMatchingService.js.map