import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  LocationPingSource,
  ShipmentLegStatus,
  ShipmentStatus,
} from '../common/enums.js';
import { LocationPing } from '../shipments/entities/location-ping.entity.js';
import { ShipmentLeg } from '../shipments/entities/shipment-leg.entity.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';

const STATUS_PROGRESS: Partial<Record<ShipmentStatus, number>> = {
  [ShipmentStatus.PENDING]: 0,
  [ShipmentStatus.PICKED_UP]: 10,
  [ShipmentStatus.IN_TRANSIT]: 50,
  [ShipmentStatus.AT_HUB]: 60,
  [ShipmentStatus.CUSTOMS_REVIEW]: 70,
  [ShipmentStatus.OUT_FOR_DELIVERY]: 90,
  [ShipmentStatus.DELIVERED]: 100,
};

interface Coordinates {
  lat: number;
  lng: number;
}

@Injectable()
export class TrackingService {
  constructor(
    @InjectRepository(Shipment)
    private readonly shipments: Repository<Shipment>,
    @InjectRepository(LocationPing)
    private readonly locationPings: Repository<LocationPing>,
    @InjectRepository(ShipmentLeg)
    private readonly shipmentLegs: Repository<ShipmentLeg>,
  ) {}

  async track(trackingNumber: string) {
    const shipment = await this.findShipment(trackingNumber);
    const [latestPing, latestReportedPing, activeLeg] = await Promise.all([
      this.locationPings.findOne({
        where: { shipmentId: shipment.id },
        order: { recordedAt: 'DESC', id: 'DESC' },
      }),
      this.locationPings.findOne({
        where: {
          shipmentId: shipment.id,
          source: LocationPingSource.REPORTED,
        },
        order: { recordedAt: 'DESC', id: 'DESC' },
      }),
      this.shipmentLegs.findOne({
        where: {
          shipmentId: shipment.id,
          status: ShipmentLegStatus.ACTIVE,
        },
      }),
    ]);
    const latestHoldEventIndex = shipment.events.findIndex(
      (event) => event.status === ShipmentStatus.ON_HOLD,
    );
    const statusBeforeHold =
      latestHoldEventIndex < 0
        ? undefined
        : shipment.events
            .slice(latestHoldEventIndex + 1)
            .find((event) => event.status !== ShipmentStatus.ON_HOLD)?.status;
    const latestHoldReason =
      shipment.events.find((event) => event.status === ShipmentStatus.ON_HOLD)
        ?.note ?? null;

    return {
      trackingNumber: shipment.trackingNumber,
      serverTime: new Date().toISOString(),
      status: shipment.status,
      serviceType: shipment.serviceType,
      origin: {
        name: shipment.origin,
        lat: shipment.originLat,
        lng: shipment.originLng,
      },
      destination: {
        name: shipment.destination,
        lat: shipment.destLat,
        lng: shipment.destLng,
      },
      expectedDelivery: shipment.expectedDelivery,
      progressPercentage: latestPing
        ? calculateDistanceProgress(
            { lat: shipment.originLat, lng: shipment.originLng },
            { lat: shipment.destLat, lng: shipment.destLng },
            latestPing,
          )
        : shipment.status === ShipmentStatus.ON_HOLD
          ? (STATUS_PROGRESS[statusBeforeHold ?? ShipmentStatus.PENDING] ?? 0)
          : (STATUS_PROGRESS[shipment.status] ?? 0),
      ...(shipment.status === ShipmentStatus.ON_HOLD
        ? { holdReason: latestHoldReason }
        : {}),
      shipper: {
        name: shipment.shipperName,
        address: shipment.shipperAddress,
        phone: maskPhone(shipment.shipperPhone),
        email: maskEmail(shipment.shipperEmail),
      },
      receiver: {
        name: shipment.receiverName,
        address: shipment.receiverAddress,
        phone: maskPhone(shipment.receiverPhone),
        email: maskEmail(shipment.receiverEmail),
      },
      shipmentType: shipment.shipmentType,
      transportMode: shipment.transportMode,
      packages: shipment.packages.map((shipmentPackage) => ({
        description: shipmentPackage.description,
        quantity: shipmentPackage.quantity,
        weightKg: shipmentPackage.weightKg,
        lengthCm: shipmentPackage.lengthCm,
        widthCm: shipmentPackage.widthCm,
        heightCm: shipmentPackage.heightCm,
      })),
      timeline: shipment.events.map((event) => ({
        status: event.status,
        location: event.location,
        note: event.note,
        createdAt: event.createdAt,
      })),
      latestLocation: latestPing
        ? {
            lat: latestPing.lat,
            lng: latestPing.lng,
            recordedAt: latestPing.recordedAt,
            source: latestPing.source,
          }
        : null,
      lastReportedAt: latestReportedPing?.recordedAt ?? null,
      activeLeg: activeLeg
        ? {
            fromLat: activeLeg.fromLat,
            fromLng: activeLeg.fromLng,
            toLat: activeLeg.toLat,
            toLng: activeLeg.toLng,
            fromLabel: activeLeg.fromLabel,
            toLabel: activeLeg.toLabel,
            startedAt: activeLeg.startedAt,
            arriveAt: activeLeg.arriveAt,
            route: activeLeg.route,
          }
        : null,
    };
  }

  async getRoute(trackingNumber: string) {
    const shipment = await this.findShipment(trackingNumber);
    const pings = await this.locationPings.find({
      where: { shipmentId: shipment.id },
      order: { recordedAt: 'DESC', id: 'DESC' },
      take: 200,
    });

    return pings
      .reverse()
      .map(({ lat, lng, recordedAt }) => ({ lat, lng, recordedAt }));
  }

  private async findShipment(trackingNumber: string): Promise<Shipment> {
    const shipment = await this.shipments.findOne({
      where: { trackingNumber },
      relations: { packages: true, events: true },
      order: { events: { createdAt: 'DESC', id: 'DESC' } },
    });
    if (!shipment) {
      throw new NotFoundException('Shipment not found');
    }
    return shipment;
  }
}

export function calculateDistanceProgress(
  origin: Coordinates,
  destination: Coordinates,
  current: Coordinates,
): number {
  const totalDistance = haversineDistance(origin, destination);
  const remainingDistance = haversineDistance(current, destination);
  if (totalDistance === 0) {
    return remainingDistance < 0.001 ? 100 : 0;
  }

  const progress = 1 - remainingDistance / totalDistance;
  return Math.round(Math.min(100, Math.max(0, progress * 100)));
}

function haversineDistance(from: Coordinates, to: Coordinates): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const latitudeDelta = radians(to.lat - from.lat);
  const longitudeDelta = radians(to.lng - from.lng);
  const fromLatitude = radians(from.lat);
  const toLatitude = radians(to.lat);

  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitude) *
      Math.cos(toLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;
  const boundedHaversine = Math.min(1, Math.max(0, haversine));
  return (
    2 *
    earthRadiusKm *
    Math.atan2(Math.sqrt(boundedHaversine), Math.sqrt(1 - boundedHaversine))
  );
}

function maskPhone(phone: string): string {
  const positions = [...phone.matchAll(/\d/g)].map((match) => match.index);
  const maskedDigits = new Set(positions.slice(0, -2));
  return phone.replace(/\d/g, (digit, index) =>
    maskedDigits.has(index) ? '•' : digit,
  );
}

function maskEmail(email: string | null): string | null {
  if (email === null) {
    return null;
  }

  const separator = email.lastIndexOf('@');
  if (separator <= 0) {
    return '•••';
  }

  const localPart = email.slice(0, separator);
  const domain = email.slice(separator + 1);
  return `${localPart[0]}${'•'.repeat(Math.max(3, localPart.length - 1))}@${domain}`;
}
