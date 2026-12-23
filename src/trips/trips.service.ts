import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, LessThanOrEqual, Repository } from 'typeorm';
import {
  LocationPingSource,
  ShipmentLegStatus,
  ShipmentStatus,
} from '../common/enums.js';
import { LocationPing } from '../shipments/entities/location-ping.entity.js';
import { ShipmentLeg } from '../shipments/entities/shipment-leg.entity.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import { TrackingGateway } from '../tracking/tracking.gateway.js';
import type { PostLocationDto } from './dto/post-location.dto.js';
import {
  buildRoute,
  haversineMeters,
  positionAlongLeg,
} from './trip-geometry.js';

const TRACKABLE_STATUSES = [
  ShipmentStatus.PICKED_UP,
  ShipmentStatus.IN_TRANSIT,
  ShipmentStatus.AT_HUB,
  ShipmentStatus.OUT_FOR_DELIVERY,
];

export interface SafeLocation {
  lat: number;
  lng: number;
  recordedAt: Date;
  source: LocationPingSource;
}

interface LocationEvent {
  trackingNumber: string;
  location: SafeLocation;
}

interface LegStartedEvent {
  trackingNumber: string;
  activeLeg: ReturnType<typeof publicActiveLeg>;
}

interface LegCancelledEvent {
  trackingNumber: string;
  latestLocation: SafeLocation | null;
}

@Injectable()
export class TripsService {
  constructor(
    @InjectRepository(Shipment)
    private readonly shipments: Repository<Shipment>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly trackingGateway: TrackingGateway,
  ) {}

  async postLocation(dto: PostLocationDto) {
    const shipmentIds = dto.shipmentIds.map(Number);
    if (shipmentIds.some((id) => id > 2_147_483_647)) {
      throw new BadRequestException('Shipment IDs are out of range');
    }

    const recordedAt = new Date();
    const result =
      dto.travelMinutes === undefined
        ? await this.recordReportedLocation(dto, shipmentIds, recordedAt)
        : await this.startTravelLeg(
            dto,
            shipmentIds,
            recordedAt,
            dto.travelMinutes,
          );

    const serverTime = new Date().toISOString();
    for (const { trackingNumber, location } of result.locations) {
      this.trackingGateway.publishLocationUpdate(trackingNumber, {
        ...location,
        serverTime,
      });
    }
    for (const { trackingNumber, latestLocation } of result.cancelledLegs) {
      this.trackingGateway.publishLegCancelled(trackingNumber, {
        latestLocation,
        serverTime,
      });
    }
    for (const { trackingNumber, activeLeg } of result.startedLegs) {
      this.trackingGateway.publishLegStarted(trackingNumber, {
        activeLeg,
        serverTime,
      });
    }

    return { updated: result.updated, recordedAt };
  }

  async cancelLeg(id: number) {
    const now = new Date();
    const result = await this.dataSource.transaction(async (manager) => {
      const legRepository = manager.getRepository(ShipmentLeg);
      const leg = await legRepository.findOne({
        where: { id, status: ShipmentLegStatus.ACTIVE },
        lock: { mode: 'pessimistic_write' },
      });
      if (!leg) {
        throw new NotFoundException('Active shipment leg not found');
      }
      const shipment = await manager.getRepository(Shipment).findOne({
        where: { id: leg.shipmentId },
        select: { trackingNumber: true },
      });
      if (!shipment) {
        throw new NotFoundException('Shipment for active leg not found');
      }

      const position = positionAlongLeg(leg, now);
      const pingRepository = manager.getRepository(LocationPing);
      const [ping] = await pingRepository.save([
        pingRepository.create({
          shipmentId: leg.shipmentId,
          ...position,
          source: LocationPingSource.ESTIMATED,
          recordedAt: now,
        }),
      ]);
      leg.status = ShipmentLegStatus.CANCELLED;
      await legRepository.save(leg);

      return {
        trackingNumber: shipment.trackingNumber,
        latestLocation: safeLocation(ping),
      };
    });

    const serverTime = new Date().toISOString();
    this.trackingGateway.publishLegCancelled(result.trackingNumber, {
      latestLocation: result.latestLocation,
      serverTime,
    });
    return { latestLocation: result.latestLocation, serverTime };
  }

  async findActive() {
    const shipments = await this.shipments.find({
      where: { status: In(TRACKABLE_STATUSES) },
      order: { createdAt: 'DESC' },
    });
    const activeLegs =
      shipments.length > 0
        ? await this.dataSource.getRepository(ShipmentLeg).find({
            where: {
              shipmentId: In(shipments.map(({ id }) => id)),
              status: ShipmentLegStatus.ACTIVE,
            },
          })
        : [];
    const activeLegsByShipment = new Map(
      activeLegs.map((leg) => [leg.shipmentId, leg]),
    );

    return shipments.map((shipment) => ({
      id: shipment.id,
      trackingNumber: shipment.trackingNumber,
      status: shipment.status,
      serviceType: shipment.serviceType,
      origin: shipment.origin,
      destination: shipment.destination,
      createdAt: shipment.createdAt,
      activeLeg: activeLegsByShipment.has(shipment.id)
        ? publicActiveLeg(activeLegsByShipment.get(shipment.id)!, true)
        : null,
    }));
  }

  @Cron(CronExpression.EVERY_30_SECONDS)
  async completeArrivedLegs(): Promise<void> {
    const now = new Date();
    const completed = await this.dataSource.transaction(async (manager) => {
      const legRepository = manager.getRepository(ShipmentLeg);
      const legs = await legRepository.find({
        where: {
          status: ShipmentLegStatus.ACTIVE,
          arriveAt: LessThanOrEqual(now),
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (legs.length === 0) {
        return [];
      }

      const shipments = await manager.getRepository(Shipment).find({
        where: { id: In(legs.map(({ shipmentId }) => shipmentId)) },
        select: { id: true, trackingNumber: true },
      });
      const trackingNumbers = new Map(
        shipments.map(({ id, trackingNumber }) => [id, trackingNumber]),
      );
      const pingRepository = manager.getRepository(LocationPing);
      const pings = await pingRepository.save(
        legs.map((leg) =>
          pingRepository.create({
            shipmentId: leg.shipmentId,
            lat: leg.toLat,
            lng: leg.toLng,
            source: LocationPingSource.ESTIMATED,
            recordedAt: now,
          }),
        ),
      );
      for (const leg of legs) {
        leg.status = ShipmentLegStatus.COMPLETED;
      }
      await legRepository.save(legs);

      return legs.map((leg, index) => ({
        trackingNumber: this.getTrackingNumber(trackingNumbers, leg.shipmentId),
        location: safeLocation(pings[index]),
      }));
    });

    const serverTime = new Date().toISOString();
    for (const { trackingNumber, location } of completed) {
      this.trackingGateway.publishLocationUpdate(trackingNumber, {
        ...location,
        serverTime,
      });
    }
  }

  private async recordReportedLocation(
    dto: PostLocationDto,
    shipmentIds: number[],
    recordedAt: Date,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const shipmentRepository = manager.getRepository(Shipment);
      const shipments = await shipmentRepository.find({
        where: { id: In(shipmentIds) },
        lock: { mode: 'pessimistic_write' },
      });
      this.validateShipments(shipments, shipmentIds.length);

      const pingRepository = manager.getRepository(LocationPing);
      const legRepository = manager.getRepository(ShipmentLeg);
      const activeLegs = await legRepository.find({
        where: {
          shipmentId: In(shipmentIds),
          status: ShipmentLegStatus.ACTIVE,
        },
        lock: { mode: 'pessimistic_write' },
      });
      const newPings: LocationPing[] = [];
      const latestLocations = new Map<number, SafeLocation | null>();
      for (const shipment of shipments) {
        const latestPing = await pingRepository.findOne({
          where: { shipmentId: shipment.id },
          order: { recordedAt: 'DESC', id: 'DESC' },
        });
        if (latestPing?.lat === dto.lat && latestPing.lng === dto.lng) {
          latestLocations.set(shipment.id, safeLocation(latestPing));
          continue;
        }

        newPings.push(
          pingRepository.create({
            shipmentId: shipment.id,
            lat: dto.lat,
            lng: dto.lng,
            source: LocationPingSource.REPORTED,
            recordedAt,
          }),
        );
      }
      const savedPings =
        newPings.length > 0 ? await pingRepository.save(newPings) : [];
      for (const ping of savedPings) {
        latestLocations.set(ping.shipmentId, safeLocation(ping));
      }

      for (const leg of activeLegs) {
        leg.status = ShipmentLegStatus.CANCELLED;
      }
      if (activeLegs.length > 0) {
        await legRepository.save(activeLegs);
      }

      const trackingNumbers = new Map(
        shipments.map((shipment) => [shipment.id, shipment.trackingNumber]),
      );
      const locations: LocationEvent[] = savedPings.map((ping) => ({
        trackingNumber: this.getTrackingNumber(
          trackingNumbers,
          ping.shipmentId,
        ),
        location: safeLocation(ping),
      }));
      const cancelledLegs: LegCancelledEvent[] = activeLegs.map((leg) => ({
        trackingNumber: this.getTrackingNumber(trackingNumbers, leg.shipmentId),
        latestLocation: latestLocations.get(leg.shipmentId) ?? null,
      }));
      return {
        updated: savedPings.length,
        locations,
        cancelledLegs,
        startedLegs: [],
      };
    });
  }

  private async startTravelLeg(
    dto: PostLocationDto,
    shipmentIds: number[],
    now: Date,
    travelMinutes: number,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const shipmentRepository = manager.getRepository(Shipment);
      const shipments = await shipmentRepository.find({
        where: { id: In(shipmentIds) },
        lock: { mode: 'pessimistic_write' },
      });
      this.validateShipments(shipments, shipmentIds.length);

      const pingRepository = manager.getRepository(LocationPing);
      const legRepository = manager.getRepository(ShipmentLeg);
      const activeLegs = await legRepository.find({
        where: {
          shipmentId: In(shipmentIds),
          status: ShipmentLegStatus.ACTIVE,
        },
        lock: { mode: 'pessimistic_write' },
      });
      const activeLegsByShipment = new Map(
        activeLegs.map((leg) => [leg.shipmentId, leg]),
      );
      const newLegs: ShipmentLeg[] = [];
      const estimatePings: LocationPing[] = [];
      const locations: LocationEvent[] = [];
      const cancelledLegs: LegCancelledEvent[] = [];
      const startedLegs: LegStartedEvent[] = [];
      const trackingNumbers = new Map(
        shipments.map((shipment) => [shipment.id, shipment.trackingNumber]),
      );

      for (const shipment of shipments) {
        const oldLeg = activeLegsByShipment.get(shipment.id);
        const latestPing = oldLeg
          ? null
          : await pingRepository.findOne({
              where: { shipmentId: shipment.id },
              order: { recordedAt: 'DESC', id: 'DESC' },
            });
        const start = oldLeg
          ? positionAlongLeg(oldLeg, now)
          : latestPing
            ? { lat: latestPing.lat, lng: latestPing.lng }
            : { lat: shipment.originLat, lng: shipment.originLng };
        if (haversineMeters(start, { lat: dto.lat, lng: dto.lng }) <= 50) {
          throw new BadRequestException(
            'Travel destination must be more than 50 metres from the start',
          );
        }

        if (oldLeg) {
          const estimate = pingRepository.create({
            shipmentId: shipment.id,
            ...start,
            source: LocationPingSource.ESTIMATED,
            recordedAt: now,
          });
          estimatePings.push(estimate);
          oldLeg.status = ShipmentLegStatus.CANCELLED;
        }

        const { mode, points } = await buildRoute(shipment.serviceType, start, {
          lat: dto.lat,
          lng: dto.lng,
        });
        newLegs.push(
          legRepository.create({
            shipmentId: shipment.id,
            fromLat: start.lat,
            fromLng: start.lng,
            toLat: dto.lat,
            toLng: dto.lng,
            fromLabel: oldLeg || latestPing ? null : shipment.origin,
            toLabel: dto.label ?? null,
            startedAt: now,
            arriveAt: new Date(now.getTime() + travelMinutes * 60_000),
            mode,
            route: points,
            status: ShipmentLegStatus.ACTIVE,
          }),
        );
      }

      if (estimatePings.length > 0) {
        const savedEstimates = await pingRepository.save(estimatePings);
        for (const ping of savedEstimates) {
          locations.push({
            trackingNumber: this.getTrackingNumber(
              trackingNumbers,
              ping.shipmentId,
            ),
            location: safeLocation(ping),
          });
          if (activeLegsByShipment.has(ping.shipmentId)) {
            cancelledLegs.push({
              trackingNumber: this.getTrackingNumber(
                trackingNumbers,
                ping.shipmentId,
              ),
              latestLocation: safeLocation(ping),
            });
          }
        }
      }
      if (activeLegs.length > 0) {
        await legRepository.save(activeLegs);
      }
      const savedLegs = await legRepository.save(newLegs);
      for (const leg of savedLegs) {
        startedLegs.push({
          trackingNumber: this.getTrackingNumber(
            trackingNumbers,
            leg.shipmentId,
          ),
          activeLeg: publicActiveLeg(leg),
        });
      }
      return {
        updated: savedLegs.length,
        locations,
        cancelledLegs,
        startedLegs,
      };
    });
  }

  private validateShipments(
    shipments: Shipment[],
    expectedCount: number,
  ): void {
    if (shipments.length !== expectedCount) {
      throw new NotFoundException('One or more shipments were not found');
    }
    const onHold = shipments.find(
      (shipment) => shipment.status === ShipmentStatus.ON_HOLD,
    );
    if (onHold) {
      throw new ConflictException(
        `Shipment ${onHold.trackingNumber} is on hold. Change its status before updating its location.`,
      );
    }
    const ineligible = shipments.filter(
      (shipment) => !TRACKABLE_STATUSES.includes(shipment.status),
    );
    if (ineligible.length > 0) {
      throw new BadRequestException(
        'Location updates are only allowed for picked-up or in-transit shipments',
      );
    }
  }

  private getTrackingNumber(
    trackingNumbers: Map<number, string>,
    shipmentId: number,
  ): string {
    const trackingNumber = trackingNumbers.get(shipmentId);
    if (!trackingNumber) {
      throw new Error('Shipment leg or location has no associated shipment');
    }
    return trackingNumber;
  }
}

function safeLocation(ping: LocationPing): SafeLocation {
  return {
    lat: ping.lat,
    lng: ping.lng,
    recordedAt: ping.recordedAt,
    source: ping.source,
  };
}

function publicActiveLeg(leg: ShipmentLeg, includeId = false) {
  return {
    ...(includeId ? { id: leg.id } : {}),
    fromLat: leg.fromLat,
    fromLng: leg.fromLng,
    toLat: leg.toLat,
    toLng: leg.toLng,
    fromLabel: leg.fromLabel,
    toLabel: leg.toLabel,
    startedAt: leg.startedAt,
    arriveAt: leg.arriveAt,
    route: leg.route,
  };
}
