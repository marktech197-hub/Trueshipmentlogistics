import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { ShipmentStatus } from '../common/enums.js';
import { LocationPing } from '../shipments/entities/location-ping.entity.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import { TrackingGateway } from '../tracking/tracking.gateway.js';
import type { PostLocationDto } from './dto/post-location.dto.js';

const TRACKABLE_STATUSES = [
  ShipmentStatus.PICKED_UP,
  ShipmentStatus.IN_TRANSIT,
  ShipmentStatus.AT_HUB,
  ShipmentStatus.OUT_FOR_DELIVERY,
];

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

    const saved = await this.dataSource.transaction(async (manager) => {
      const shipmentRepository = manager.getRepository(Shipment);
      const shipments = await shipmentRepository.find({
        where: { id: In(shipmentIds) },
        lock: { mode: 'pessimistic_write' },
      });

      if (shipments.length !== shipmentIds.length) {
        throw new NotFoundException('One or more shipments were not found');
      }

      const ineligible = shipments.filter(
        (shipment) => !TRACKABLE_STATUSES.includes(shipment.status),
      );
      if (ineligible.length > 0) {
        throw new BadRequestException(
          'Location updates are only allowed for picked-up or in-transit shipments',
        );
      }

      const pingRepository = manager.getRepository(LocationPing);
      const changedShipments: LocationPing[] = [];
      for (const shipment of shipments) {
        const latestPing = await pingRepository.findOne({
          where: { shipmentId: shipment.id },
          order: { recordedAt: 'DESC', id: 'DESC' },
        });
        if (latestPing?.lat === dto.lat && latestPing.lng === dto.lng) {
          continue;
        }
        changedShipments.push(
          pingRepository.create({
            shipmentId: shipment.id,
            lat: dto.lat,
            lng: dto.lng,
            recordedAt,
          }),
        );
      }
      const pings =
        changedShipments.length > 0
          ? await pingRepository.save(changedShipments)
          : [];
      const trackingNumbers = new Map(
        shipments.map((shipment) => [shipment.id, shipment.trackingNumber]),
      );
      return pings.map((ping) => {
        const trackingNumber = trackingNumbers.get(ping.shipmentId);
        if (!trackingNumber) {
          throw new Error('Saved location has no associated shipment');
        }
        return { trackingNumber, ping };
      });
    });

    for (const { trackingNumber, ping } of saved) {
      this.trackingGateway.publishLocationUpdate(trackingNumber, {
        lat: ping.lat,
        lng: ping.lng,
        recordedAt: ping.recordedAt,
      });
    }

    return { updated: saved.length, recordedAt };
  }

  async findActive() {
    const shipments = await this.shipments.find({
      where: { status: In(TRACKABLE_STATUSES) },
      order: { createdAt: 'DESC' },
    });

    return shipments.map((shipment) => ({
      id: shipment.id,
      trackingNumber: shipment.trackingNumber,
      status: shipment.status,
      serviceType: shipment.serviceType,
      origin: shipment.origin,
      destination: shipment.destination,
      createdAt: shipment.createdAt,
    }));
  }
}
