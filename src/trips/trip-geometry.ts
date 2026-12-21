import { greatCircle } from '@turf/great-circle';
import { ServiceType, ShipmentLegMode } from '../common/enums.js';
import type { RoutePoint } from '../shipments/entities/shipment-leg.entity.js';
import { ShipmentLeg } from '../shipments/entities/shipment-leg.entity.js';

interface Coordinates {
  lat: number;
  lng: number;
}

interface Route {
  mode: ShipmentLegMode;
  points: RoutePoint[];
}

const STRAIGHT_LINE_POINTS = 32;
const GREAT_CIRCLE_POINTS = 64;
const MAX_ROAD_POINTS = 300;

export async function buildRoute(
  serviceType: ServiceType,
  from: Coordinates,
  to: Coordinates,
): Promise<Route> {
  if (serviceType === ServiceType.ROAD) {
    const roadRoute = await fetchRoadRoute(from, to);
    if (roadRoute) {
      return { mode: ShipmentLegMode.ROAD, points: roadRoute };
    }
  }

  if (serviceType === ServiceType.AIR) {
    try {
      const feature = greatCircle([from.lng, from.lat], [to.lng, to.lat], {
        npoints: GREAT_CIRCLE_POINTS,
      });
      const lines =
        feature.geometry.type === 'LineString'
          ? [feature.geometry.coordinates]
          : feature.geometry.coordinates;
      const points = lines.flatMap((line) =>
        line.map(([lng, lat]): RoutePoint => [lat, lng]),
      );
      if (points.length >= 2) {
        return { mode: ShipmentLegMode.AIR, points };
      }
    } catch {
      // Fall back to a straight route if the great-circle geometry cannot be built.
    }
  }

  return {
    mode: ShipmentLegMode.STRAIGHT,
    points: interpolateStraightLine(from, to, STRAIGHT_LINE_POINTS),
  };
}

export function positionAlongLeg(leg: ShipmentLeg, now: Date): Coordinates {
  const duration = leg.arriveAt.getTime() - leg.startedAt.getTime();
  const progress =
    duration <= 0
      ? 1
      : Math.min(
          1,
          Math.max(0, (now.getTime() - leg.startedAt.getTime()) / duration),
        );
  const points = leg.route;
  if (points.length < 2) {
    return {
      lat: leg.fromLat + (leg.toLat - leg.fromLat) * progress,
      lng: leg.fromLng + (leg.toLng - leg.fromLng) * progress,
    };
  }
  const segmentDistances = points
    .slice(1)
    .map((point, index) =>
      haversineMeters(
        { lat: points[index][0], lng: points[index][1] },
        { lat: point[0], lng: point[1] },
      ),
    );
  const totalDistance = segmentDistances.reduce(
    (total, distance) => total + distance,
    0,
  );
  if (totalDistance === 0) {
    return { lat: points[0][0], lng: points[0][1] };
  }

  let distanceToTravel = totalDistance * progress;
  for (let index = 0; index < segmentDistances.length; index += 1) {
    const segmentDistance = segmentDistances[index];
    if (
      distanceToTravel <= segmentDistance ||
      index === segmentDistances.length - 1
    ) {
      const segmentProgress =
        segmentDistance === 0
          ? 0
          : Math.min(1, distanceToTravel / segmentDistance);
      return {
        lat:
          points[index][0] +
          (points[index + 1][0] - points[index][0]) * segmentProgress,
        lng:
          points[index][1] +
          (points[index + 1][1] - points[index][1]) * segmentProgress,
      };
    }
    distanceToTravel -= segmentDistance;
  }

  return { lat: points.at(-1)![0], lng: points.at(-1)![1] };
}

export function haversineMeters(from: Coordinates, to: Coordinates): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(to.lat - from.lat);
  const longitudeDelta = radians(to.lng - from.lng);
  const fromLatitude = radians(from.lat);
  const toLatitude = radians(to.lat);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitude) *
      Math.cos(toLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;
  return (
    6_371_000 *
    2 *
    Math.atan2(
      Math.sqrt(Math.min(1, Math.max(0, haversine))),
      Math.sqrt(1 - Math.min(1, Math.max(0, haversine))),
    )
  );
}

async function fetchRoadRoute(
  from: Coordinates,
  to: Coordinates,
): Promise<RoutePoint[] | null> {
  const apiKey = process.env.ORS_API_KEY;
  if (!apiKey) {
    return null;
  }

  try {
    const response = await fetch(
      'https://api.openrouteservice.org/v2/directions/driving-car/geojson',
      {
        method: 'POST',
        headers: {
          Authorization: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          coordinates: [
            [from.lng, from.lat],
            [to.lng, to.lat],
          ],
        }),
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!response.ok) {
      return null;
    }

    const payload: unknown = await response.json();
    const coordinates = getRoadCoordinates(payload);
    if (!coordinates || coordinates.length < 2) {
      return null;
    }

    const points = coordinates.map(([lng, lat]): RoutePoint => [lat, lng]);
    return decimate(points, MAX_ROAD_POINTS);
  } catch {
    return null;
  }
}

function getRoadCoordinates(payload: unknown): [number, number][] | null {
  if (!payload || typeof payload !== 'object' || !('features' in payload)) {
    return null;
  }
  const features = payload.features;
  if (!Array.isArray(features) || features.length === 0) {
    return null;
  }
  const geometry = features[0]?.geometry;
  if (
    !geometry ||
    typeof geometry !== 'object' ||
    !('coordinates' in geometry) ||
    !Array.isArray(geometry.coordinates)
  ) {
    return null;
  }

  const coordinates: unknown[] = geometry.coordinates;
  if (!coordinates.every(isRoadCoordinate)) {
    return null;
  }
  return coordinates;
}

function isRoadCoordinate(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number' &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1])
  );
}

function decimate(points: RoutePoint[], maxPoints: number): RoutePoint[] {
  if (points.length <= maxPoints) {
    return points;
  }
  return Array.from({ length: maxPoints }, (_, index) => {
    const sourceIndex = Math.round(
      (index * (points.length - 1)) / (maxPoints - 1),
    );
    return points[sourceIndex];
  });
}

function interpolateStraightLine(
  from: Coordinates,
  to: Coordinates,
  pointCount: number,
): RoutePoint[] {
  return Array.from({ length: pointCount }, (_, index) => {
    const progress = index / (pointCount - 1);
    return [
      from.lat + (to.lat - from.lat) * progress,
      from.lng + (to.lng - from.lng) * progress,
    ];
  });
}
