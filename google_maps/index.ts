import {
  LatLng,
  decodePolyline,
  encodePolyline,
  polylineLengthKm,
  projectPointOntoPolyline,
} from './polyline';
import {
  MAHARASHTRA_ROAD_NODES,
  findCorridorShortestPath,
  searchRoadNodes,
} from './roadCorridors';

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

export function isConfiguredMapsKey(apiKey?: string): boolean {
  if (!apiKey) return false;
  const normalized = apiKey.trim().toLowerCase();
  if (!normalized) return false;
  return (
    !normalized.includes('your_') &&
    !normalized.includes('placeholder') &&
    !normalized.includes('changeme') &&
    !normalized.includes('replace_') &&
    normalized.length >= 20
  );
}

export class GoogleMapsService {
  private readonly apiKey: string | undefined;
  private readonly nodeEnv: string;

  constructor(options?: { apiKey?: string; nodeEnv?: string }) {
    this.apiKey = options?.apiKey ?? process.env.GOOGLE_MAPS_API_KEY;
    this.nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  }

  get hasValidApiKey(): boolean {
    return isConfiguredMapsKey(this.apiKey);
  }

  private assertCanFallback(feature: string): void {
    if (this.nodeEnv === 'production' && !this.hasValidApiKey) {
      throw new Error(
        `GOOGLE_MAPS_API_KEY is required in production for ${feature}; dev-fallback is disabled in production.`
      );
    }
  }

  /**
   * Computes real road route distance, duration, and encoded polyline using Google Routes API v2,
   * or deterministic road-corridor graph fallback in non-production environments when key is a placeholder.
   */
  async computeRoute(input: RouteComputeInput): Promise<RouteComputeResult> {
    if (this.hasValidApiKey && this.apiKey) {
      const body: Record<string, unknown> = {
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
          'X-Goog-FieldMask':
            'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.description',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Google Routes API error (${response.status}): ${errText}`);
      }

      const data = (await response.json()) as {
        routes?: Array<{
          distanceMeters?: number;
          duration?: string;
          polyline?: { encodedPolyline?: string };
          description?: string;
        }>;
      };

      const route = data.routes?.[0];
      if (!route || !route.polyline?.encodedPolyline) {
        throw new Error('Google Routes API returned no route for the given coordinates');
      }

      const distanceKm = Number(((route.distanceMeters ?? 0) / 1000).toFixed(2));
      const durationSec = Number((route.duration ?? '0s').replace('s', '')) || 0;
      const durationMinutes = Math.max(1, Math.round(durationSec / 60));
      const polylinePoints = decodePolyline(route.polyline.encodedPolyline);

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
    const fallback = findCorridorShortestPath(
      input.origin,
      input.destination,
      input.intermediates ?? []
    );

    return {
      distanceKm: fallback.distanceKm,
      durationMinutes: fallback.durationMinutes,
      encodedPolyline: fallback.encodedPolyline,
      polylinePoints: fallback.polylinePoints,
      viaHighways: fallback.viaHighways,
      source: 'dev-fallback',
      isFallback: true,
      warning:
        'Using deterministic road-corridor dev-fallback because GOOGLE_MAPS_API_KEY is not configured.',
    };
  }

  /**
   * Google Places Autocomplete proxy (v1 API) with dev-fallback for Maharashtra & India corridors.
   */
  async autocompletePlaces(
    input: string,
    options?: { sessionToken?: string; countryCode?: string }
  ): Promise<{ suggestions: PlaceSuggestion[]; source: 'google_places_api' | 'dev-fallback'; isFallback: boolean }> {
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

      const data = (await response.json()) as {
        suggestions?: Array<{
          placePrediction?: {
            placeId?: string;
            text?: { text?: string };
            structuredFormat?: {
              mainText?: { text?: string };
              secondaryText?: { text?: string };
            };
          };
        }>;
      };

      const suggestions: PlaceSuggestion[] = (data.suggestions ?? [])
        .filter((s) => s.placePrediction?.placeId)
        .map((s) => {
          const p = s.placePrediction!;
          return {
            placeId: p.placeId!,
            description: p.text?.text ?? '',
            mainText: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '',
            secondaryText: p.structuredFormat?.secondaryText?.text ?? '',
            source: 'google_places_api',
          };
        });

      return { suggestions, source: 'google_places_api', isFallback: false };
    }

    this.assertCanFallback('autocompletePlaces');
    const nodes = searchRoadNodes(query);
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

  async getPlaceDetails(placeId: string): Promise<PlaceDetailResult> {
    if (this.hasValidApiKey && this.apiKey && !placeId.startsWith('dev_place_')) {
      const response = await fetch(
        `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
        {
          headers: {
            'X-Goog-Api-Key': this.apiKey,
            'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,addressComponents',
          },
        }
      );
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Google Place Details error (${response.status}): ${errText}`);
      }
      const data = (await response.json()) as {
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
        addressComponents?: Array<{ longText?: string; types?: string[] }>;
      };

      const cityComp = data.addressComponents?.find((c) =>
        c.types?.includes('locality')
      );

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
    const node =
      MAHARASHTRA_ROAD_NODES.find((n) => n.id === nodeId) ?? MAHARASHTRA_ROAD_NODES[0];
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
  async calculateDistanceMatrix(
    origins: LatLng[],
    destinations: LatLng[]
  ): Promise<{ entries: DistanceMatrixEntry[]; source: 'google_distance_matrix_api' | 'dev-fallback'; isFallback: boolean }> {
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
      const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${encodeURIComponent(
        origParam
      )}&destinations=${encodeURIComponent(destParam)}&mode=driving&units=metric&key=${encodeURIComponent(
        this.apiKey
      )}`;

      const response = await fetch(url);
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Google Distance Matrix error (${response.status}): ${errText}`);
      }
      const data = (await response.json()) as {
        status?: string;
        rows?: Array<{
          elements?: Array<{
            status?: string;
            distance?: { value?: number };
            duration?: { value?: number };
          }>;
        }>;
      };

      const entries: DistanceMatrixEntry[] = [];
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
    const entries: DistanceMatrixEntry[] = [];
    origins.forEach((origin, originIndex) => {
      destinations.forEach((dest, destinationIndex) => {
        const path = findCorridorShortestPath(origin, dest);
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

  decodePolyline(encoded: string): LatLng[] {
    return decodePolyline(encoded);
  }

  encodePolyline(points: LatLng[]): string {
    return encodePolyline(points);
  }

  polylineLengthKm(points: LatLng[]): number {
    return polylineLengthKm(points);
  }

  projectPointOntoPolyline(point: LatLng, polyline: LatLng[]) {
    return projectPointOntoPolyline(point, polyline);
  }
}
