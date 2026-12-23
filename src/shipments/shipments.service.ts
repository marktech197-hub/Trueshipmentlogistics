import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, QueryFailedError, Repository } from 'typeorm';
import {
  LocationPingSource,
  ShipmentLegStatus,
  ShipmentStatus,
} from '../common/enums.js';
import { ShipmentEvent } from './entities/shipment-event.entity.js';
import { LocationPing } from './entities/location-ping.entity.js';
import { ShipmentLeg } from './entities/shipment-leg.entity.js';
import { ShipmentPackage } from './entities/shipment-package.entity.js';
import { Shipment } from './entities/shipment.entity.js';
import type { CreateShipmentDto } from './dto/create-shipment.dto.js';
import type { ListShipmentsQueryDto } from './dto/list-shipments-query.dto.js';
import type { UpdateShipmentDto } from './dto/update-shipment.dto.js';
import type { CreateShipmentEventDto } from './dto/create-shipment-event.dto.js';
import { generateTrackingNumber } from './shipment.util.js';
import { ShipmentRealtimeEvents } from './shipment-realtime-events.service.js';
import type { ShipmentNotificationEvent } from '../notifications/shipment-notification-event.js';
import { positionAlongLeg } from '../trips/trip-geometry.js';

class TrackingNumberCollisionError extends Error {}

@Injectable()
export class ShipmentsService {
  private readonly logger = new Logger(ShipmentsService.name);

  constructor(
    @InjectRepository(Shipment)
    private readonly shipments: Repository<Shipment>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly realtimeEvents: ShipmentRealtimeEvents,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(dto: CreateShipmentDto): Promise<Shipment> {
    this.validateDeclaredValue(dto.declaredValue, dto.currency);
    const prefix =
      this.configService.get<string>('TRACKING_PREFIX')?.trim() || 'TSL';
    if (!/^[A-Za-z0-9-]{1,20}$/.test(prefix)) {
      throw new BadRequestException('TRACKING_PREFIX is invalid');
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const trackingNumber = generateTrackingNumber(prefix);
      let result: { shipment: Shipment; event: ShipmentEvent };
      try {
        result = await this.dataSource.transaction(async (manager) => {
          const shipmentRepository = manager.getRepository(Shipment);
          const collision = await shipmentRepository.existsBy({
            trackingNumber,
          });
          if (collision) {
            throw new TrackingNumberCollisionError();
          }

          const {
            packages: packageInputs,
            expectedDelivery,
            declaredValue,
          } = dto;
          const shipment = await shipmentRepository.save(
            shipmentRepository.create({
              serviceType: dto.serviceType,
              shipperName: dto.shipperName,
              shipperAddress: dto.shipperAddress,
              shipperPhone: dto.shipperPhone,
              shipperEmail: dto.shipperEmail ?? null,
              receiverName: dto.receiverName,
              receiverAddress: dto.receiverAddress,
              receiverPhone: dto.receiverPhone,
              receiverEmail: dto.receiverEmail ?? null,
              origin: dto.origin,
              originLat: dto.originLat,
              originLng: dto.originLng,
              destination: dto.destination,
              destLat: dto.destLat,
              destLng: dto.destLng,
              trackingNumber,
              status: ShipmentStatus.PENDING,
              expectedDelivery: expectedDelivery
                ? new Date(expectedDelivery)
                : null,
              declaredValue:
                declaredValue === undefined || declaredValue === null
                  ? null
                  : declaredValue.toFixed(2),
              currency: dto.currency ?? null,
              shipmentType: dto.shipmentType ?? null,
              transportMode: dto.transportMode ?? null,
            }),
          );
          const packageRepository = manager.getRepository(ShipmentPackage);
          shipment.packages = await packageRepository.save(
            packageInputs.map((packageInput) =>
              packageRepository.create(
                Object.assign({}, packageInput, {
                  shipmentId: shipment.id,
                }),
              ),
            ),
          );
          const eventRepository = manager.getRepository(ShipmentEvent);
          const event = await eventRepository.save(
            eventRepository.create({
              shipmentId: shipment.id,
              status: ShipmentStatus.PENDING,
              location: null,
              note: null,
            }),
          );
          return { shipment, event };
        });
      } catch (error) {
        if (
          error instanceof TrackingNumberCollisionError ||
          this.isTrackingNumberConflict(error)
        ) {
          continue;
        }
        throw error;
      }

      this.emitNotification('shipment.created', {
        shipment: result.shipment,
        event: result.event,
        notifyCustomer: dto.notifyCustomer ?? true,
      });
      return result.shipment;
    }

    throw new ConflictException(
      'Could not allocate a unique tracking number; retry the request',
    );
  }

  async findAll(query: ListShipmentsQueryDto) {
    const queryBuilder = this.shipments.createQueryBuilder('shipment');
    if (query.search?.trim()) {
      const search = `%${query.search.trim()}%`;
      queryBuilder.andWhere(
        new Brackets((where) => {
          where
            .where('shipment.trackingNumber ILIKE :search', { search })
            .orWhere('shipment.shipperName ILIKE :search', { search })
            .orWhere('shipment.receiverName ILIKE :search', { search });
        }),
      );
    }
    if (query.status) {
      queryBuilder.andWhere('shipment.status = :status', {
        status: query.status,
      });
    }
    if (query.serviceType) {
      queryBuilder.andWhere('shipment.serviceType = :serviceType', {
        serviceType: query.serviceType,
      });
    }

    const [data, total] = await queryBuilder
      .orderBy('shipment.createdAt', query.sortOrder)
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return {
      data,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  async findOne(id: number): Promise<Shipment> {
    const shipment = await this.shipments.findOne({
      where: { id },
      relations: { packages: true, events: true },
      order: { events: { createdAt: 'DESC', id: 'DESC' } },
    });
    if (!shipment) {
      throw new NotFoundException('Shipment not found');
    }
    return shipment;
  }

  async findEvents(id: number): Promise<ShipmentEvent[]> {
    return (await this.findOne(id)).events;
  }

  async addEvent(
    id: number,
    dto: CreateShipmentEventDto,
  ): Promise<ShipmentEvent> {
    const result = await this.dataSource.transaction(async (manager) => {
      const shipmentRepository = manager.getRepository(Shipment);
      const shipment = await shipmentRepository.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!shipment) {
        throw new NotFoundException('Shipment not found');
      }

      shipment.status = dto.status;
      await shipmentRepository.save(shipment);

      const eventRepository = manager.getRepository(ShipmentEvent);
      const event = await eventRepository.save(
        eventRepository.create({
          shipmentId: id,
          status: dto.status,
          location: dto.location ?? null,
          note: dto.note ?? null,
        }),
      );
      let latestLocation: {
        lat: number;
        lng: number;
        recordedAt: Date;
        source: LocationPingSource;
      } | null = null;
      if (dto.status === ShipmentStatus.ON_HOLD) {
        const legRepository = manager.getRepository(ShipmentLeg);
        const leg = await legRepository.findOne({
          where: { shipmentId: id, status: ShipmentLegStatus.ACTIVE },
          lock: { mode: 'pessimistic_write' },
        });
        if (leg) {
          const now = new Date();
          const position = positionAlongLeg(leg, now);
          const pingRepository = manager.getRepository(LocationPing);
          const ping = await pingRepository.save(
            pingRepository.create({
              shipmentId: id,
              ...position,
              source: LocationPingSource.ESTIMATED,
              recordedAt: now,
            }),
          );
          leg.status = ShipmentLegStatus.CANCELLED;
          await legRepository.save(leg);
          latestLocation = {
            lat: ping.lat,
            lng: ping.lng,
            recordedAt: ping.recordedAt,
            source: ping.source,
          };
        }
      }
      return { shipment, event, latestLocation };
    });

    this.realtimeEvents.publishNewEvent({
      trackingNumber: result.shipment.trackingNumber,
      status: result.event.status,
      location: result.event.location,
      note: result.event.note,
      createdAt: result.event.createdAt,
    });
    if (result.latestLocation) {
      this.realtimeEvents.publishLegCancelled({
        trackingNumber: result.shipment.trackingNumber,
        latestLocation: result.latestLocation,
      });
    }
    this.emitNotification('shipment.status_changed', {
      shipment: result.shipment,
      event: result.event,
      notifyCustomer: dto.notifyCustomer ?? true,
    });
    return result.event;
  }

  private emitNotification(
    eventName: 'shipment.created' | 'shipment.status_changed',
    notification: ShipmentNotificationEvent,
  ): void {
    try {
      this.eventEmitter.emit(eventName, notification);
    } catch (error) {
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      this.logger.error(`Could not dispatch ${eventName} event: ${errorName}`);
    }
  }

  async update(id: number, dto: UpdateShipmentDto): Promise<Shipment> {
    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Shipment);
      const shipment = await repository.findOneBy({ id });
      if (!shipment) {
        throw new NotFoundException('Shipment not found');
      }

      const { packages, expectedDelivery, declaredValue, currency } = dto;
      const mergedValue =
        declaredValue === undefined
          ? shipment.declaredValue
            ? Number(shipment.declaredValue)
            : null
          : declaredValue;
      const mergedCurrency =
        currency === undefined ? shipment.currency : currency;
      this.validateDeclaredValue(mergedValue, mergedCurrency);

      if (dto.serviceType !== undefined) shipment.serviceType = dto.serviceType;
      if (dto.shipperName !== undefined) shipment.shipperName = dto.shipperName;
      if (dto.shipperAddress !== undefined)
        shipment.shipperAddress = dto.shipperAddress;
      if (dto.shipperPhone !== undefined)
        shipment.shipperPhone = dto.shipperPhone;
      if (dto.shipperEmail !== undefined)
        shipment.shipperEmail = dto.shipperEmail;
      if (dto.receiverName !== undefined)
        shipment.receiverName = dto.receiverName;
      if (dto.receiverAddress !== undefined)
        shipment.receiverAddress = dto.receiverAddress;
      if (dto.receiverPhone !== undefined)
        shipment.receiverPhone = dto.receiverPhone;
      if (dto.receiverEmail !== undefined)
        shipment.receiverEmail = dto.receiverEmail;
      if (dto.origin !== undefined) shipment.origin = dto.origin;
      if (dto.originLat !== undefined) shipment.originLat = dto.originLat;
      if (dto.originLng !== undefined) shipment.originLng = dto.originLng;
      if (dto.destination !== undefined) shipment.destination = dto.destination;
      if (dto.destLat !== undefined) shipment.destLat = dto.destLat;
      if (dto.destLng !== undefined) shipment.destLng = dto.destLng;
      if (dto.shipmentType !== undefined)
        shipment.shipmentType = dto.shipmentType;
      if (dto.transportMode !== undefined)
        shipment.transportMode = dto.transportMode;
      if (currency !== undefined) shipment.currency = currency;
      if (expectedDelivery !== undefined) {
        shipment.expectedDelivery = expectedDelivery
          ? new Date(expectedDelivery)
          : null;
      }
      if (declaredValue !== undefined) {
        shipment.declaredValue =
          declaredValue === null ? null : declaredValue.toFixed(2);
      }
      await repository.save(shipment);

      if (packages !== undefined) {
        await manager.delete(ShipmentPackage, { shipmentId: id });
        if (packages) {
          const packageRepository = manager.getRepository(ShipmentPackage);
          await packageRepository.save(
            packages.map((packageInput) =>
              packageRepository.create(
                Object.assign({}, packageInput, { shipmentId: id }),
              ),
            ),
          );
        }
      }
    });
    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    try {
      const result = await this.shipments.delete({ id });
      if (!result.affected) {
        throw new NotFoundException('Shipment not found');
      }
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        typeof error.driverError === 'object' &&
        error.driverError !== null &&
        'code' in error.driverError &&
        error.driverError.code === '23503' &&
        'constraint' in error.driverError &&
        error.driverError.constraint === 'FK_invoices_shipment_id'
      ) {
        throw new ConflictException(
          'A shipment with an invoice cannot be deleted',
        );
      }
      throw error;
    }
  }

  private validateDeclaredValue(
    declaredValue?: number | null,
    currency?: string | null,
  ): void {
    const valueProvided = declaredValue !== undefined && declaredValue !== null;
    const currencyProvided = currency !== undefined && currency !== null;
    if (valueProvided !== currencyProvided) {
      throw new BadRequestException(
        'declaredValue and currency must be provided together',
      );
    }
  }

  private isTrackingNumberConflict(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) {
      return false;
    }
    const driverError = error.driverError as {
      code?: string;
      constraint?: string;
    };
    return (
      driverError.code === '23505' &&
      driverError.constraint === 'IDX_shipments_tracking_number'
    );
  }
}
