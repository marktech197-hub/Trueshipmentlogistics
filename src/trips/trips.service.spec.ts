import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import {
  LocationPingSource,
  ServiceType,
  ShipmentLegMode,
  ShipmentLegStatus,
  ShipmentStatus,
} from '../common/enums.js';
import { LocationPing } from '../shipments/entities/location-ping.entity.js';
import { ShipmentLeg } from '../shipments/entities/shipment-leg.entity.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import { TrackingGateway } from '../tracking/tracking.gateway.js';
import { TripsService } from './trips.service.js';

describe('TripsService', () => {
  let service: TripsService;
  let dataSource: {
    transaction: ReturnType<typeof vi.fn>;
    getRepository: ReturnType<typeof vi.fn>;
  };
  let shipmentRepository: Record<string, ReturnType<typeof vi.fn>>;
  let locationPingRepository: Record<string, ReturnType<typeof vi.fn>>;
  let legRepository: Record<string, ReturnType<typeof vi.fn>>;
  let trackingGateway: Record<string, ReturnType<typeof vi.fn>>;
  let transactionCommitted: boolean;

  beforeEach(async () => {
    transactionCommitted = false;
    shipmentRepository = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(shipment()),
    };
    locationPingRepository = {
      create: vi.fn((value: object) => value),
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(null),
      save: vi.fn(async (pings: Array<Record<string, unknown>>) =>
        pings.map((ping, index) => ({ ...ping, id: index + 10 })),
      ),
    };
    legRepository = {
      create: vi.fn((value: object) => value),
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(null),
      save: vi.fn(
        async (legs: Record<string, unknown>[] | Record<string, unknown>) => {
          const values = Array.isArray(legs) ? legs : [legs];
          return values.map((leg, index) => ({ ...leg, id: index + 20 }));
        },
      ),
    };
    const repositoryFor = (
      entity: typeof Shipment | typeof LocationPing | typeof ShipmentLeg,
    ) =>
      entity === Shipment
        ? shipmentRepository
        : entity === LocationPing
          ? locationPingRepository
          : legRepository;
    const manager = {
      getRepository: vi.fn(repositoryFor),
    };
    dataSource = {
      transaction: vi.fn(
        async (
          work: (transactionManager: typeof manager) => Promise<unknown>,
        ) => {
          const result = await work(manager);
          transactionCommitted = true;
          return result;
        },
      ),
      getRepository: vi.fn(repositoryFor),
    };
    trackingGateway = {
      publishLocationUpdate: vi.fn(() => {
        expect(transactionCommitted).toBe(true);
      }),
      publishLegStarted: vi.fn(() => {
        expect(transactionCommitted).toBe(true);
      }),
      publishLegCancelled: vi.fn(() => {
        expect(transactionCommitted).toBe(true);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TripsService,
        { provide: getRepositoryToken(Shipment), useValue: shipmentRepository },
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: TrackingGateway, useValue: trackingGateway },
      ],
    }).compile();

    service = module.get(TripsService);
  });

  it('saves and broadcasts a reported location per eligible shipment', async () => {
    shipmentRepository.find.mockResolvedValue([
      {
        id: 11,
        trackingNumber: 'TSL111111111111',
        status: ShipmentStatus.IN_TRANSIT,
      },
      {
        id: 12,
        trackingNumber: 'TSL222222222222',
        status: ShipmentStatus.AT_HUB,
      },
    ]);

    const result = await service.postLocation({
      shipmentIds: ['11', '12'],
      lat: 5.56,
      lng: -0.2,
    });

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(locationPingRepository.save).toHaveBeenCalledTimes(1);
    expect(locationPingRepository.save).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          shipmentId: 11,
          lat: 5.56,
          lng: -0.2,
          source: LocationPingSource.REPORTED,
        }),
        expect.objectContaining({
          shipmentId: 12,
          lat: 5.56,
          lng: -0.2,
          source: LocationPingSource.REPORTED,
        }),
      ]),
    );
    expect(trackingGateway.publishLocationUpdate).toHaveBeenCalledTimes(2);
    expect(trackingGateway.publishLocationUpdate).toHaveBeenCalledWith(
      'TSL111111111111',
      expect.objectContaining({
        lat: 5.56,
        lng: -0.2,
        source: LocationPingSource.REPORTED,
        serverTime: expect.any(String),
      }),
    );
    expect(result.updated).toBe(2);
  });

  it('preserves duplicate-ping skipping', async () => {
    shipmentRepository.find.mockResolvedValue([
      {
        id: 11,
        trackingNumber: 'TSL111111111111',
        status: ShipmentStatus.IN_TRANSIT,
      },
    ]);
    locationPingRepository.findOne.mockResolvedValue({
      id: 9,
      lat: 5.56,
      lng: -0.2,
      recordedAt: new Date('2026-01-03T11:00:00.000Z'),
      source: LocationPingSource.REPORTED,
    });

    const result = await service.postLocation({
      shipmentIds: ['11'],
      lat: 5.56,
      lng: -0.2,
    });

    expect(locationPingRepository.save).not.toHaveBeenCalled();
    expect(trackingGateway.publishLocationUpdate).not.toHaveBeenCalled();
    expect(result.updated).toBe(0);
  });

  it('cancels active legs when a reported GPS point is submitted', async () => {
    shipmentRepository.find.mockResolvedValue([shipment()]);
    legRepository.find.mockResolvedValue([
      {
        id: 21,
        shipmentId: 11,
        status: ShipmentLegStatus.ACTIVE,
      },
    ]);

    await service.postLocation({
      shipmentIds: ['11'],
      lat: 1,
      lng: 1,
    });

    expect(legRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({ status: ShipmentLegStatus.CANCELLED }),
    ]);
    expect(trackingGateway.publishLegCancelled).toHaveBeenCalledWith(
      'TSL111111111111',
      expect.objectContaining({
        latestLocation: expect.objectContaining({
          lat: 1,
          lng: 1,
          source: LocationPingSource.REPORTED,
        }),
        serverTime: expect.any(String),
      }),
    );
  });

  it('rejects the whole batch when any shipment is ineligible', async () => {
    shipmentRepository.find.mockResolvedValue([
      {
        id: 11,
        trackingNumber: 'TSL111111111111',
        status: ShipmentStatus.IN_TRANSIT,
      },
      {
        id: 12,
        trackingNumber: 'TSL222222222222',
        status: ShipmentStatus.PENDING,
      },
    ]);

    await expect(
      service.postLocation({ shipmentIds: ['11', '12'], lat: 0, lng: 0 }),
    ).rejects.toThrow('Location updates are only allowed');
    expect(locationPingRepository.save).not.toHaveBeenCalled();
    expect(trackingGateway.publishLocationUpdate).not.toHaveBeenCalled();
  });

  it('rejects location updates for shipments on hold with the tracking number', async () => {
    const heldShipment = shipment();
    heldShipment.status = ShipmentStatus.ON_HOLD;
    shipmentRepository.find.mockResolvedValue([heldShipment]);

    await expect(
      service.postLocation({ shipmentIds: ['11'], lat: 1, lng: 1 }),
    ).rejects.toThrow(
      new ConflictException(
        'Shipment TSL111111111111 is on hold. Change its status before updating its location.',
      ),
    );
    expect(locationPingRepository.save).not.toHaveBeenCalled();
    expect(trackingGateway.publishLocationUpdate).not.toHaveBeenCalled();
  });

  it('only queries trackable statuses for the active shipment list', async () => {
    await service.findActive();

    expect(shipmentRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: expect.objectContaining({
            _value: expect.not.arrayContaining([ShipmentStatus.ON_HOLD]),
          }),
        },
      }),
    );
  });

  it('starts a timed leg from the latest location or shipment origin', async () => {
    shipmentRepository.find.mockResolvedValue([shipment()]);

    const result = await service.postLocation({
      shipmentIds: ['11'],
      lat: 1,
      lng: 1,
      travelMinutes: 45,
      label: 'Destination',
    });

    expect(legRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({
        shipmentId: 11,
        fromLat: 0,
        fromLng: 0,
        toLat: 1,
        toLng: 1,
        toLabel: 'Destination',
        mode: ShipmentLegMode.STRAIGHT,
        status: ShipmentLegStatus.ACTIVE,
        route: expect.any(Array),
      }),
    ]);
    const [savedLeg] = await legRepository.save.mock.results[0].value;
    expect(savedLeg.arriveAt.getTime() - savedLeg.startedAt.getTime()).toBe(
      45 * 60_000,
    );
    expect(trackingGateway.publishLegStarted).toHaveBeenCalledWith(
      'TSL111111111111',
      expect.objectContaining({
        activeLeg: expect.objectContaining({ toLabel: 'Destination' }),
        serverTime: expect.any(String),
      }),
    );
    expect(result.updated).toBe(1);
  });

  it('replaces an active leg from its distance-interpolated current position', async () => {
    shipmentRepository.find.mockResolvedValue([shipment()]);
    const now = Date.now();
    const oldLeg = {
      id: 31,
      shipmentId: 11,
      fromLat: 0,
      fromLng: 0,
      toLat: 0,
      toLng: 10,
      fromLabel: null,
      toLabel: 'Old destination',
      startedAt: new Date(now - 60_000),
      arriveAt: new Date(now + 60_000),
      route: [
        [0, 0],
        [0, 10],
      ] as [number, number][],
      status: ShipmentLegStatus.ACTIVE,
      shipment: shipment(),
    };
    legRepository.find.mockResolvedValue([oldLeg]);

    await service.postLocation({
      shipmentIds: ['11'],
      lat: 1,
      lng: 10,
      travelMinutes: 20,
    });

    expect(locationPingRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({
        shipmentId: 11,
        lat: expect.closeTo(0, 3),
        lng: expect.closeTo(5, 1),
        source: LocationPingSource.ESTIMATED,
      }),
    ]);
    expect(oldLeg.status).toBe(ShipmentLegStatus.CANCELLED);
    expect(legRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({
        fromLat: expect.closeTo(0, 3),
        fromLng: expect.closeTo(5, 1),
        status: ShipmentLegStatus.ACTIVE,
      }),
    ]);
    expect(trackingGateway.publishLegCancelled).toHaveBeenCalledTimes(1);
  });

  it('rejects timed travel when the destination is within 50 metres', async () => {
    shipmentRepository.find.mockResolvedValue([shipment()]);

    await expect(
      service.postLocation({
        shipmentIds: ['11'],
        lat: 0,
        lng: 0.0001,
        travelMinutes: 10,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(locationPingRepository.save).not.toHaveBeenCalled();
    expect(legRepository.save).not.toHaveBeenCalled();
    expect(trackingGateway.publishLegStarted).not.toHaveBeenCalled();
  });

  it('cancels a leg and records its estimated current position', async () => {
    const activeLeg = {
      id: 41,
      shipmentId: 11,
      fromLat: 0,
      fromLng: 0,
      toLat: 0,
      toLng: 10,
      startedAt: new Date(Date.now() - 60_000),
      arriveAt: new Date(Date.now() + 60_000),
      route: [
        [0, 0],
        [0, 10],
      ] as [number, number][],
      status: ShipmentLegStatus.ACTIVE,
      shipment: shipment(),
    };
    legRepository.findOne.mockResolvedValue(activeLeg);

    const result = await service.cancelLeg(41);

    expect(locationPingRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({
        shipmentId: 11,
        lng: expect.closeTo(5, 1),
        source: LocationPingSource.ESTIMATED,
      }),
    ]);
    expect(activeLeg.status).toBe(ShipmentLegStatus.CANCELLED);
    expect(trackingGateway.publishLegCancelled).toHaveBeenCalledWith(
      'TSL111111111111',
      expect.objectContaining({
        latestLocation: expect.objectContaining({
          source: LocationPingSource.ESTIMATED,
        }),
        serverTime: expect.any(String),
      }),
    );
    expect(result.latestLocation.source).toBe(LocationPingSource.ESTIMATED);
  });

  it('completes arrived legs without changing shipment status', async () => {
    const completedLeg = {
      id: 51,
      shipmentId: 11,
      toLat: 1,
      toLng: 2,
      arriveAt: new Date(Date.now() - 1000),
      status: ShipmentLegStatus.ACTIVE,
      shipment: shipment(),
    };
    legRepository.find.mockResolvedValue([completedLeg]);
    shipmentRepository.find.mockResolvedValue([shipment()]);

    await service.completeArrivedLegs();

    expect(completedLeg.status).toBe(ShipmentLegStatus.COMPLETED);
    expect(completedLeg.shipment.status).toBe(ShipmentStatus.IN_TRANSIT);
    expect(locationPingRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({
        shipmentId: 11,
        lat: 1,
        lng: 2,
        source: LocationPingSource.ESTIMATED,
      }),
    ]);
    expect(trackingGateway.publishLocationUpdate).toHaveBeenCalledWith(
      'TSL111111111111',
      expect.objectContaining({
        lat: 1,
        lng: 2,
        source: LocationPingSource.ESTIMATED,
        serverTime: expect.any(String),
      }),
    );
  });
});

function shipment() {
  return {
    id: 11,
    trackingNumber: 'TSL111111111111',
    status: ShipmentStatus.IN_TRANSIT,
    serviceType: ServiceType.SEA,
    originLat: 0,
    originLng: 0,
  } as Shipment;
}
