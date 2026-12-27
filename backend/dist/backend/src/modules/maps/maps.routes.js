"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.googleMapsService = exports.mapsRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const env_1 = require("../../config/env");
const http_1 = require("../../common/http");
const validate_1 = require("../../middleware/validate");
const index_1 = require("../../../../google_maps/index");
exports.mapsRouter = (0, express_1.Router)();
exports.googleMapsService = new index_1.GoogleMapsService({
    apiKey: env_1.ENV.GOOGLE_MAPS_API_KEY,
    nodeEnv: env_1.ENV.NODE_ENV,
});
exports.mapsRouter.get('/autocomplete', async (req, res, next) => {
    try {
        const input = String(req.query.input ?? '');
        const sessionToken = typeof req.query.sessiontoken === 'string' ? req.query.sessiontoken : undefined;
        const result = await exports.googleMapsService.autocompletePlaces(input, { sessionToken });
        (0, http_1.sendSuccess)(res, result);
    }
    catch (err) {
        next(err);
    }
});
exports.mapsRouter.get('/place-details', async (req, res, next) => {
    try {
        const placeId = String(req.query.place_id ?? '').trim();
        if (!placeId) {
            throw new http_1.AppError(400, 'MISSING_PLACE_ID', 'place_id query parameter is required');
        }
        const details = await exports.googleMapsService.getPlaceDetails(placeId);
        if (!details) {
            throw new http_1.AppError(404, 'PLACE_NOT_FOUND', 'Place not found');
        }
        (0, http_1.sendSuccess)(res, details);
    }
    catch (err) {
        next(err);
    }
});
const latLngSchema = zod_1.z.object({
    lat: zod_1.z.number().min(-90).max(90),
    lng: zod_1.z.number().min(-180).max(180),
});
const routePreviewSchema = zod_1.z.object({
    origin: latLngSchema,
    destination: latLngSchema,
    waypoints: zod_1.z.array(latLngSchema).optional(),
});
exports.mapsRouter.post('/route-preview', (0, validate_1.validateBody)(routePreviewSchema), async (req, res, next) => {
    try {
        const body = req.body;
        const route = await exports.googleMapsService.computeRoute({
            origin: body.origin,
            destination: body.destination,
            intermediates: body.waypoints,
        });
        (0, http_1.sendSuccess)(res, {
            distance_km: route.distanceKm,
            duration_mins: route.durationMinutes,
            polyline: route.encodedPolyline,
            points: route.polylinePoints,
            via_highways: route.viaHighways,
            source: route.source === 'google_routes_api' ? 'google_routes' : 'dev_corridor_fallback',
            is_fallback: route.isFallback,
            warning: route.warning,
        });
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=maps.routes.js.map