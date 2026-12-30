"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GoogleMapsService = void 0;
exports.isConfiguredMapsKey = isConfiguredMapsKey;
const polyline_1 = require("./polyline");
const roadCorridors_1 = require("./roadCorridors");
__exportStar(require("./polyline"), exports);
__exportStar(require("./roadCorridors"), exports);
function isConfiguredMapsKey(apiKey) {
    if (!apiKey)
        return false;
    const normalized = apiKey.trim().toLowerCase();
    if (!normalized)
        return false;
    return (!normalized.includes('your_') &&
        !normalized.includes('placeholder') &&
        !normalized.includes('changeme') &&
        !normalized.includes('replace_') &&
        normalized.length >= 20);
}
class GoogleMapsService {
    apiKey;
    nodeEnv;
    constructor(options) {
        this.apiKey = options?.apiKey ?? process.env.GOOGLE_MAPS_API_KEY;
        this.nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV ?? 'development';
    }
    get hasValidApiKey() {
        return isConfiguredMapsKey(this.apiKey);
    }
    assertCanFallback(feature) {
        if (this.nodeEnv === 'production' && !this.hasValidApiKey && process.env.ALLOW_MAPS_FALLBACK !== 'true') {
            throw new Error(`GOOGLE_MAPS_API_KEY is required in production for ${feature}; dev-fallback is disabled in production.`);
        }
    }
    /**
     * Computes real road route distance, duration, and encoded polyline using Google Routes API v2,
     * or deterministic road-corridor graph fallback in non-production environments when key is a placeholder.
     */
    async computeRoute(input) {
        if (this.hasValidApiKey && this.apiKey) {
            const body = {
                origin: {
                    location: { latLng: { latitude: input.origin.lat, longitude: input.origin.lng } },
                },
                destination: {
                    location: {
                        latLng: { latitude: input.destination.lat, longitude: input.destination.lng },
                    },
                },
                travelMode: input.travelMode ?? 'DRIVE',
                routingPreference: 'TRAFFIC_AWARE',
                computeAlternativeRoutes: false,
                languageCode: 'en-IN',
                units: 'METRIC',
            };
            if (input.intermediates && input.intermediates.length > 0) {
                body.intermediates = input.intermediates.map((wp) => ({
                    location: { latLng: { latitude: wp.lat, longitude: wp.lng } },
                }));
            }
            const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Goog-Api-Key': this.apiKey,
                    'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.description',
                },
                body: JSON.stringify(body),
            });
            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Google Routes API error (${response.status}): ${errText}`);
            }
            const data = (await response.json());
            const route = data.routes?.[0];
            if (!route || !route.polyline?.encodedPolyline) {
                throw new Error('Google Routes API returned no route for the given coordinates');
            }
            const distanceKm = Number(((route.distanceMeters ?? 0) / 1000).toFixed(2));
            const durationSec = Number((route.duration ?? '0s').replace('s', '')) || 0;
            const durationMinutes = Math.max(1, Math.round(durationSec / 60));
            const polylinePoints = (0, polyline_1.decodePolyline)(route.polyline.encodedPolyline);
            return {
                distanceKm,
                durationMinutes,
                encodedPolyline: route.polyline.encodedPolyline,
                polylinePoints,
                viaHighways: route.description ? [route.description] : [],
                source: 'google_routes_api',
                isFallback: false,
            };
        }
        this.assertCanFallback('computeRoute');
        const fallback = (0, roadCorridors_1.findCorridorShortestPath)(input.origin, input.destination, input.intermediates ?? []);
        return {
            distanceKm: fallback.distanceKm,
            durationMinutes: fallback.durationMinutes,
            encodedPolyline: fallback.encodedPolyline,
            polylinePoints: fallback.polylinePoints,
            viaHighways: fallback.viaHighways,
            source: 'dev-fallback',
            isFallback: true,
            warning: 'Using deterministic road-corridor dev-fallback because GOOGLE_MAPS_API_KEY is not configured.',
        };
    }
    /**
     * Google Places Autocomplete proxy (v1 API) with dev-fallback for Maharashtra & India corridors.
     */
    async autocompletePlaces(input, options) {
        const query = input.trim();
        if (!query) {
            return {
                suggestions: [],
                source: this.hasValidApiKey ? 'google_places_api' : 'dev-fallback',
                isFallback: !this.hasValidApiKey,
            };
        }
        if (this.hasValidApiKey && this.apiKey) {
            const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Goog-Api-Key': this.apiKey,
                },
                body: JSON.stringify({
                    input: query,
                    includedRegionCodes: [options?.countryCode ?? 'IN'],
                    sessionToken: options?.sessionToken,
                }),
            });
            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Google Places Autocomplete error (${response.status}): ${errText}`);
            }
            const data = (await response.json());
            const suggestions = (data.suggestions ?? [])
                .filter((s) => s.placePrediction?.placeId)
                .map((s) => {
                const p = s.placePrediction;
                return {
                    placeId: p.placeId,
                    description: p.text?.text ?? '',
                    mainText: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '',
                    secondaryText: p.structuredFormat?.secondaryText?.text ?? '',
                    source: 'google_places_api',
                };
            });
            return { suggestions, source: 'google_places_api', isFallback: false };
        }
        this.assertCanFallback('autocompletePlaces');
        const nodes = (0, roadCorridors_1.searchRoadNodes)(query);
        return {
            suggestions: nodes.map((n) => ({
                placeId: `dev_place_${n.id}`,
                description: `${n.name}, ${n.state}, India`,
                mainText: n.name,
                secondaryText: `${n.city}, ${n.state}, India`,
                lat: n.lat,
                lng: n.lng,
                source: 'dev-fallback',
            })),
            source: 'dev-fallback',
            isFallback: true,
        };
    }
    async getPlaceDetails(placeId) {
        if (this.hasValidApiKey && this.apiKey && !placeId.startsWith('dev_place_')) {
            const response = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
                headers: {
                    'X-Goog-Api-Key': this.apiKey,
                    'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,addressComponents',
                },
            });
            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Google Place Details error (${response.status}): ${errText}`);
            }
            const data = (await response.json());
            const cityComp = data.addressComponents?.find((c) => c.types?.includes('locality'));
            return {
                placeId: data.id ?? placeId,
                name: data.displayName?.text ?? data.formattedAddress ?? placeId,
                formattedAddress: data.formattedAddress ?? '',
                city: cityComp?.longText,
                lat: data.location?.latitude ?? 0,
                lng: data.location?.longitude ?? 0,
                source: 'google_places_api',
            };
        }
        this.assertCanFallback('getPlaceDetails');
        const nodeId = placeId.replace(/^dev_place_/, '');
        const node = roadCorridors_1.MAHARASHTRA_ROAD_NODES.find((n) => n.id === nodeId) ?? roadCorridors_1.MAHARASHTRA_ROAD_NODES[0];
        return {
            placeId,
            name: node.name,
            formattedAddress: `${node.name}, ${node.state}, India`,
            city: node.city,
            lat: node.lat,
            lng: node.lng,
            source: 'dev-fallback',
        };
    }
    /**
     * Google Distance Matrix / Road Distance Calculator (never raw straight-line).
     */
    async calculateDistanceMatrix(origins, destinations) {
        if (origins.length === 0 || destinations.length === 0) {
            return {
                entries: [],
                source: this.hasValidApiKey ? 'google_distance_matrix_api' : 'dev-fallback',
                isFallback: !this.hasValidApiKey,
            };
        }
        if (this.hasValidApiKey && this.apiKey) {
            const origParam = origins.map((o) => `${o.lat},${o.lng}`).join('|');
            const destParam = destinations.map((d) => `${d.lat},${d.lng}`).join('|');
            const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${encodeURIComponent(origParam)}&destinations=${encodeURIComponent(destParam)}&mode=driving&units=metric&key=${encodeURIComponent(this.apiKey)}`;
            const response = await fetch(url);
            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Google Distance Matrix error (${response.status}): ${errText}`);
            }
            const data = (await response.json());
            const entries = [];
            (data.rows ?? []).forEach((row, originIndex) => {
                (row.elements ?? []).forEach((el, destinationIndex) => {
                    entries.push({
                        originIndex,
                        destinationIndex,
                        distanceKm: Number((((el.distance?.value ?? 0) / 1000)).toFixed(2)),
                        durationMinutes: Math.max(1, Math.round((el.duration?.value ?? 0) / 60)),
                        status: el.status === 'OK' ? 'OK' : 'ZERO_RESULTS',
                        source: 'google_distance_matrix_api',
                    });
                });
            });
            return { entries, source: 'google_distance_matrix_api', isFallback: false };
        }
        this.assertCanFallback('calculateDistanceMatrix');
        const entries = [];
        origins.forEach((origin, originIndex) => {
            destinations.forEach((dest, destinationIndex) => {
                const path = (0, roadCorridors_1.findCorridorShortestPath)(origin, dest);
                entries.push({
                    originIndex,
                    destinationIndex,
                    distanceKm: path.distanceKm,
                    durationMinutes: path.durationMinutes,
                    status: 'OK',
                    source: 'dev-fallback',
                });
            });
        });
        return { entries, source: 'dev-fallback', isFallback: true };
    }
    decodePolyline(encoded) {
        return (0, polyline_1.decodePolyline)(encoded);
    }
    encodePolyline(points) {
        return (0, polyline_1.encodePolyline)(points);
    }
    polylineLengthKm(points) {
        return (0, polyline_1.polylineLengthKm)(points);
    }
    projectPointOntoPolyline(point, polyline) {
        return (0, polyline_1.projectPointOntoPolyline)(point, polyline);
    }
}
exports.GoogleMapsService = GoogleMapsService;
//# sourceMappingURL=index.js.map