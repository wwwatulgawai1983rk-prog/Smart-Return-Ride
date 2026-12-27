import { Router } from 'express';
import { z } from 'zod';
import { ENV } from '../../config/env';
import { AppError, sendSuccess } from '../../common/http';
import { validateBody } from '../../middleware/validate';
import { GoogleMapsService } from '../../../../google_maps/index';

export const mapsRouter = Router();

export const googleMapsService = new GoogleMapsService({
  apiKey: ENV.GOOGLE_MAPS_API_KEY,
  nodeEnv: ENV.NODE_ENV,
});

mapsRouter.get('/autocomplete', async (req, res, next) => {
  try {
    const input = String(req.query.input ?? '');
    const sessionToken =
      typeof req.query.sessiontoken === 'string' ? req.query.sessiontoken : undefined;
    const result = await googleMapsService.autocompletePlaces(input, { sessionToken });
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

mapsRouter.get('/place-details', async (req, res, next) => {
  try {
    const placeId = String(req.query.place_id ?? '').trim();
    if (!placeId) {
      throw new AppError(400, 'MISSING_PLACE_ID', 'place_id query parameter is required');
    }
    const details = await googleMapsService.getPlaceDetails(placeId);
    if (!details) {
      throw new AppError(404, 'PLACE_NOT_FOUND', 'Place not found');
    }
    sendSuccess(res, details);
  } catch (err) {
    next(err);
  }
});

const latLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const routePreviewSchema = z.object({
  origin: latLngSchema,
  destination: latLngSchema,
  waypoints: z.array(latLngSchema).optional(),
});

mapsRouter.post('/route-preview', validateBody(routePreviewSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof routePreviewSchema>;
    const route = await googleMapsService.computeRoute({
      origin: body.origin,
      destination: body.destination,
      intermediates: body.waypoints,
    });
    sendSuccess(res, {
      distance_km: route.distanceKm,
      duration_mins: route.durationMinutes,
      polyline: route.encodedPolyline,
      points: route.polylinePoints,
      via_highways: route.viaHighways,
      source: route.source === 'google_routes_api' ? 'google_routes' : 'dev_corridor_fallback',
      is_fallback: route.isFallback,
      warning: route.warning,
    });
  } catch (err) {
    next(err);
  }
});
