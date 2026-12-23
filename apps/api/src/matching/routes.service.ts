import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import { calculateDistance, pickups } from '@foodloop/database';
import { DatabaseService } from '../database/database.service';
import { ComputeRouteDto, RouteWaypointDto } from './dto/match-request.dto';

export interface RouteSegmentResult {
  distanceMeters: number;
  distanceKm: number;
  durationSeconds: number;
  durationMinutes: number;
  durationText: string;
  encodedPolyline: string;
  path: Array<{ lat: number; lng: number }>;
  provider: 'GOOGLE_ROUTES_API' | 'POSTGIS_GEODESIC_FALLBACK';
  googleRoutesConfigured: boolean;
}

@Injectable()
export class RoutesService {
  private readonly logger = new Logger(RoutesService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
  ) {}

  private encodePolyline(points: Array<{ lat: number; lng: number }>): string {
    let prevLat = 0;
    let prevLng = 0;
    let result = '';

    const encodeValue = (num: number) => {
      let v = num < 0 ? ~(num << 1) : num << 1;
      while (v >= 0x20) {
        result += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
        v >>= 5;
      }
      result += String.fromCharCode(v + 63);
    };

    for (const p of points) {
      const lat = Math.round(p.lat * 1e5);
      const lng = Math.round(p.lng * 1e5);
      encodeValue(lat - prevLat);
      encodeValue(lng - prevLng);
      prevLat = lat;
      prevLng = lng;
    }

    return result;
  }

  private decodePolyline(encoded: string): Array<{ lat: number; lng: number }> {
    const poly: Array<{ lat: number; lng: number }> = [];
    let index = 0;
    let lat = 0;
    let lng = 0;

    while (index < encoded.length) {
      let b: number;
      let shift = 0;
      let result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
      lat += dlat;

      shift = 0;
      result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
      lng += dlng;

      poly.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }

    return poly;
  }

  private formatDuration(seconds: number): string {
    const mins = Math.max(1, Math.round(seconds / 60));
    if (mins < 60) return `${mins} min`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
  }

  private isRealApiKey(key: string): boolean {
    const trimmed = key.trim();
    return Boolean(trimmed && !trimmed.toLowerCase().startsWith('your_'));
  }

  private async computeSegment(
    origin: RouteWaypointDto,
    destination: RouteWaypointDto,
    travelMode: 'DRIVE' | 'TWO_WHEELER' | 'BICYCLE' | 'WALK' = 'TWO_WHEELER',
  ): Promise<RouteSegmentResult> {
    const rawKey = this.configService.get<string>('app.googleMapsServerApiKey', '');
    const serverApiKey = this.isRealApiKey(rawKey) ? rawKey.trim() : '';

    if (serverApiKey) {
      try {
        const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': serverApiKey,
            'X-Goog-FieldMask':
              'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline',
          },
          body: JSON.stringify({
            origin: {
              location: {
                latLng: { latitude: origin.latitude, longitude: origin.longitude },
              },
            },
            destination: {
              location: {
                latLng: { latitude: destination.latitude, longitude: destination.longitude },
              },
            },
            travelMode,
            routingPreference:
              travelMode === 'DRIVE' || travelMode === 'TWO_WHEELER'
                ? 'TRAFFIC_AWARE'
                : 'ROUTING_PREFERENCE_UNSPECIFIED',
            computeAlternativeRoutes: false,
            units: 'METRIC',
          }),
        });

        if (res.ok) {
          const payload = (await res.json()) as {
            routes?: Array<{
              distanceMeters?: number;
              duration?: string;
              polyline?: { encodedPolyline?: string };
            }>;
          };
          const route = payload.routes?.[0];
          if (route) {
            const distanceMeters = route.distanceMeters ?? 0;
            const durationSeconds = route.duration
              ? parseInt(route.duration.replace('s', ''), 10) || 60
              : 60;
            const encodedPolyline = route.polyline?.encodedPolyline || '';
            const path = encodedPolyline
              ? this.decodePolyline(encodedPolyline)
              : [
                  { lat: origin.latitude, lng: origin.longitude },
                  { lat: destination.latitude, lng: destination.longitude },
                ];

            return {
              distanceMeters,
              distanceKm: Math.round((distanceMeters / 1000) * 100) / 100,
              durationSeconds,
              durationMinutes: Math.max(1, Math.round(durationSeconds / 60)),
              durationText: this.formatDuration(durationSeconds),
              encodedPolyline,
              path,
              provider: 'GOOGLE_ROUTES_API',
              googleRoutesConfigured: true,
            };
          }
        } else {
          const errText = await res.text();
          this.logger.warn(`Google Routes API returned ${res.status}: ${errText}`);
        }
      } catch (err: any) {
        this.logger.warn(`Google Routes API request failed: ${err.message}`);
      }
    }

    // PostGIS geodesic corridor fallback when server API key is not configured or unreachable
    const meters = await calculateDistance(
      { latitude: origin.latitude, longitude: origin.longitude },
      { latitude: destination.latitude, longitude: destination.longitude },
      this.databaseService.client,
    );
    // Urban road detour factor ~1.28x over geodesic distance
    const estimatedRoadMeters = Math.round(meters * 1.28);
    const speedKmh =
      travelMode === 'WALK' ? 5 : travelMode === 'BICYCLE' ? 16 : travelMode === 'TWO_WHEELER' ? 26 : 30;
    const durationSeconds = Math.max(
      120,
      Math.round((estimatedRoadMeters / 1000 / speedKmh) * 3600),
    );
    const path = [
      { lat: origin.latitude, lng: origin.longitude },
      {
        lat: (origin.latitude + destination.latitude) / 2,
        lng: (origin.longitude + destination.longitude) / 2,
      },
      { lat: destination.latitude, lng: destination.longitude },
    ];

    return {
      distanceMeters: estimatedRoadMeters,
      distanceKm: Math.round((estimatedRoadMeters / 1000) * 100) / 100,
      durationSeconds,
      durationMinutes: Math.max(1, Math.round(durationSeconds / 60)),
      durationText: this.formatDuration(durationSeconds),
      encodedPolyline: this.encodePolyline(path),
      path,
      provider: 'POSTGIS_GEODESIC_FALLBACK',
      googleRoutesConfigured: Boolean(serverApiKey),
    };
  }

  async computeRoutes(dto: ComputeRouteDto) {
    const travelMode = dto.travelMode ?? 'TWO_WHEELER';

    if (dto.pickupPoint && dto.deliveryPoint) {
      const pickupOrigin = dto.origin ?? dto.deliveryPoint;
      const [pickupRoute, deliveryRoute] = await Promise.all([
        this.computeSegment(pickupOrigin, dto.pickupPoint, travelMode),
        this.computeSegment(dto.pickupPoint, dto.deliveryPoint, travelMode),
      ]);

      const totalDistanceMeters = pickupRoute.distanceMeters + deliveryRoute.distanceMeters;
      const totalDurationSeconds = pickupRoute.durationSeconds + deliveryRoute.durationSeconds;

      if (dto.pickupId) {
        await this.databaseService.client
          .update(pickups)
          .set({
            routePolyline: deliveryRoute.encodedPolyline,
            estimatedDistanceKm: deliveryRoute.distanceKm,
            estimatedDurationMin: deliveryRoute.durationMinutes,
            updatedAt: new Date(),
          })
          .where(eq(pickups.id, dto.pickupId));
      }

      return {
        travelMode,
        pickupRoute,
        deliveryRoute,
        totalDistanceKm: Math.round((totalDistanceMeters / 1000) * 100) / 100,
        totalDurationMinutes: Math.max(1, Math.round(totalDurationSeconds / 60)),
        totalDurationText: this.formatDuration(totalDurationSeconds),
        provider: deliveryRoute.provider,
        googleRoutesConfigured: deliveryRoute.googleRoutesConfigured,
      };
    }

    if (!dto.origin || !dto.destination) {
      throw new BadRequestException(
        'Provide either (origin + destination) or (pickupPoint + deliveryPoint)',
      );
    }

    const route = await this.computeSegment(dto.origin, dto.destination, travelMode);
    if (dto.pickupId) {
      await this.databaseService.client
        .update(pickups)
        .set({
          routePolyline: route.encodedPolyline,
          estimatedDistanceKm: route.distanceKm,
          estimatedDurationMin: route.durationMinutes,
          updatedAt: new Date(),
        })
        .where(eq(pickups.id, dto.pickupId));
    }

    return {
      travelMode,
      route,
      pickupRoute: route,
      deliveryRoute: route,
      totalDistanceKm: route.distanceKm,
      totalDurationMinutes: route.durationMinutes,
      totalDurationText: route.durationText,
      provider: route.provider,
      googleRoutesConfigured: route.googleRoutesConfigured,
    };
  }
}
