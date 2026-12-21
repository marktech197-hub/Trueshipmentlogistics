import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { ShipmentStatus, ServiceType } from '../common/enums.js';
import { ShipmentEvent } from './entities/shipment-event.entity.js';
import { ShipmentPackage } from './entities/shipment-package.entity.js';
import { Shipment } from './entities/shipment.entity.js';
import { ShipmentRealtimeEvents } from './shipment-realtime-events.service.js';
import { ShipmentsService } from './shipments.service.js';

describe('ShipmentsService', () => {
  let service: ShipmentsService;
  let dataSource: { transaction: ReturnType<typeof vi.fn> };
  let shipmentRepository: Record<string, ReturnType<typeof vi.fn>>;
  let packageRepository: Record<string, ReturnType<typeof vi.fn>>;
  let eventRepository: Record<string, ReturnType<typeof vi.fn>>;
  let realtimeEvents: { publishNewEvent: ReturnType<typeof vi.fn> };
  let eventEmitter: { emit: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    shipmentRepository = {
      existsBy: vi.fn().mockResolvedValue(false),
      create: vi.fn((value: object) => value),
      save: vi.fn(async (value: object) => ({ ...value, id: 42 })),
      findOne: vi.fn(),
      delete: vi.fn(),
    };
    packageRepository = {
      create: vi.fn((value: object) => value),
      save: vi.fn(async (values: object[]) =>
        values.map((value, index) => ({ ...value, id: index + 1 })),
      ),
    };
    eventRepository = {
      create: vi.fn((value: object) => value),
      save: vi.fn(async (value: object) => ({
        ...value,
        id: 43,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      })),
    };
    realtimeEvents = { publishNewEvent: vi.fn() };
    eventEmitter = { emit: vi.fn() };
    const manager = {
      getRepository: vi.fn((entity: typeof Shipment) => {
        if (entity === Shipment) return shipmentRepository;
        if (entity === ShipmentPackage) return packageRepository;
        if (entity === ShipmentEvent) return eventRepository;
        throw new Error('Unexpected entity repository');
      }),
    };
    dataSource = {
      transaction: vi.fn(
        (work: (transactionManager: typeof manager) => Promise<unknown>) =>
          work(manager),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ShipmentsService,
        { provide: getRepositoryToken(Shipment), useValue: shipmentRepository },
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: ConfigService, useValue: { get: vi.fn() } },
        { provide: ShipmentRealtimeEvents, useValue: realtimeEvents },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();

    service = module.get(ShipmentsService);
  });

  const createDto = () => ({
    serviceType: ServiceType.ROAD,
    shipperName: 'Sender',
    shipperAddress: 'Sender address',
    shipperPhone: '+12025550100',
    shipperEmail: 'sender@example.com',
    receiverName: 'Receiver',
    receiverAddress: 'Receiver address',
    receiverPhone: '+12025550101',
    receiverEmail: 'receiver@example.com',
    origin: 'Accra, Ghana',
    originLat: 5.56,
    originLng: -0.2,
    destination: 'Lagos, Nigeria',
    destLat: 6.45,
    destLng: 3.4,
    packages: [
      {
        description: 'Documents',
        quantity: 1,
        weightKg: 0.5,
      },
    ],
  });

  it('creates shipment, packages, and the initial pending event in one transaction', async () => {
    const result = await service.create(createDto());

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(result.trackingNumber).toMatch(/^TSL\d{12}$/);
    expect(result.status).toBe(ShipmentStatus.PENDING);
    expect(packageRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({
        shipmentId: 42,
        description: 'Documents',
        quantity: 1,
      }),
    ]);
    expect(eventRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        shipmentId: 42,
        status: ShipmentStatus.PENDING,
      }),
    );
  });

  it('retries when the generated tracking number already exists', async () => {
    shipmentRepository.existsBy
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    const result = await service.create(createDto());

    expect(shipmentRepository.existsBy).toHaveBeenCalledTimes(2);
    expect(dataSource.transaction).toHaveBeenCalledTimes(2);
    expect(result.trackingNumber).toMatch(/^TSL\d{12}$/);
    expect(packageRepository.save).toHaveBeenCalledTimes(1);
    expect(eventRepository.save).toHaveBeenCalledTimes(1);
  });

  it('updates status and stores the event transactionally before publishing it', async () => {
    shipmentRepository.findOne.mockResolvedValue({
      id: 42,
      trackingNumber: 'TSL123456789012',
      status: ShipmentStatus.IN_TRANSIT,
    });

    const result = await service.addEvent(42, {
      status: ShipmentStatus.OUT_FOR_DELIVERY,
      location: 'Lagos, Nigeria',
      note: 'With local courier',
    });

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(shipmentRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: ShipmentStatus.OUT_FOR_DELIVERY }),
    );
    expect(eventRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        shipmentId: 42,
        status: ShipmentStatus.OUT_FOR_DELIVERY,
        location: 'Lagos, Nigeria',
      }),
    );
    expect(realtimeEvents.publishNewEvent).toHaveBeenCalledWith({
      trackingNumber: 'TSL123456789012',
      status: ShipmentStatus.OUT_FOR_DELIVERY,
      location: 'Lagos, Nigeria',
      note: 'With local courier',
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    expect(result.id).toBe(43);
  });

  it('loads events newest first', async () => {
    const events = [{ id: 2 }, { id: 1 }];
    shipmentRepository.findOne.mockResolvedValue({ events });

    await expect(service.findEvents(42)).resolves.toEqual(events);
    expect(shipmentRepository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 42 },
        order: { events: { createdAt: 'DESC', id: 'DESC' } },
      }),
    );
  });

  it('returns a conflict when deleting a shipment that has an invoice', async () => {
    const driverError = Object.assign(new Error('foreign key violation'), {
      code: '23503',
      constraint: 'FK_invoices_shipment_id',
    });
    shipmentRepository.delete.mockRejectedValue(
      new QueryFailedError('DELETE FROM shipments', [], driverError),
    );

    await expect(service.remove(42)).rejects.toThrow(ConflictException);
  });
});
