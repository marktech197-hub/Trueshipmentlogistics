import { getRepositoryToken } from '@nestjs/typeorm';
import { Test, TestingModule } from '@nestjs/testing';
import { ServiceType, ShipmentStatus } from '../common/enums.js';
import { LocationPingSource } from '../common/enums.js';
import { LocationPing } from '../shipments/entities/location-ping.entity.js';
import { ShipmentLeg } from '../shipments/entities/shipment-leg.entity.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import { TrackingService } from './tracking.service.js';

describe('TrackingService', () => {
  let service: TrackingService;
  let shipments: { findOne: ReturnType<typeof vi.fn> };
  let locationPings: {
    find: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
  };
  let shipmentLegs: { findOne: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    shipments = { findOne: vi.fn() };
    locationPings = { find: vi.fn(), findOne: vi.fn() };
    shipmentLegs = { findOne: vi.fn().mockResolvedValue(null) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TrackingService,
        { provide: getRepositoryToken(Shipment), useValue: shipments },
        { provide: getRepositoryToken(LocationPing), useValue: locationPings },
        { provide: getRepositoryToken(ShipmentLeg), useValue: shipmentLegs },
      ],
    }).compile();

    service = module.get(TrackingService);
  });

  it('returns a public projection with masked contacts and GPS progress', async () => {
    shipments.findOne.mockResolvedValue({
      id: 17,
      trackingNumber: 'TSL123456789012',
      status: ShipmentStatus.IN_TRANSIT,
      serviceType: ServiceType.ROAD,
      origin: 'Origin',
      originLat: 0,
      originLng: 0,
      destination: 'Destination',
      destLat: 0,
      destLng: 10,
      expectedDelivery: null,
      shipperName: 'Sender',
      shipperAddress: 'Sender address',
      shipperPhone: '+1 202-555-0160',
      shipperEmail: 'jane.doe@example.com',
      receiverName: 'Receiver',
      receiverAddress: 'Receiver address',
      receiverPhone: '+1 202-555-0199',
      receiverEmail: 'john@example.com',
      shipmentType: 'Parcel',
      transportMode: 'Truck',
      packages: [
        {
          id: 101,
          description: 'Documents',
          quantity: 1,
          weightKg: 0.5,
          lengthCm: null,
          widthCm: null,
          heightCm: null,
        },
      ],
      events: [
        {
          id: 55,
          status: ShipmentStatus.IN_TRANSIT,
          location: 'Mid-route',
          note: 'On the way',
          createdAt: new Date('2026-01-02T00:00:00Z'),
        },
      ],
    });
    locationPings.findOne.mockResolvedValue({
      id: 300,
      lat: 0,
      lng: 5,
      recordedAt: new Date('2026-01-03T00:00:00Z'),
      source: LocationPingSource.REPORTED,
    });
    shipmentLegs.findOne.mockResolvedValue({
      fromLat: 0,
      fromLng: 1,
      toLat: 0,
      toLng: 5,
      fromLabel: null,
      toLabel: 'Hub',
      startedAt: new Date('2026-01-02T00:00:00Z'),
      arriveAt: new Date('2026-01-04T00:00:00Z'),
      route: [
        [0, 1],
        [0, 5],
      ],
    });
    locationPings.findOne.mockImplementation(({ where }) =>
      where.source === LocationPingSource.REPORTED
        ? {
            recordedAt: new Date('2026-01-03T00:00:00Z'),
          }
        : {
            id: 300,
            lat: 0,
            lng: 5,
            recordedAt: new Date('2026-01-03T00:00:00Z'),
            source: LocationPingSource.REPORTED,
          },
    );

    const result = await service.track('TSL123456789012');
    const serialized = JSON.stringify(result);

    expect(result.progressPercentage).toBe(50);
    expect(result.latestLocation).toEqual({
      lat: 0,
      lng: 5,
      recordedAt: new Date('2026-01-03T00:00:00Z'),
      source: LocationPingSource.REPORTED,
    });
    expect(result.lastReportedAt).toEqual(new Date('2026-01-03T00:00:00Z'));
    expect(result.activeLeg).toEqual(
      expect.objectContaining({ toLabel: 'Hub', toLat: 0, toLng: 5 }),
    );
    expect(result.serverTime).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(result.shipper.phone).not.toContain('202');
    expect(result.shipper.phone.endsWith('60')).toBe(true);
    expect(result.shipper.email).toBe('j•••••••@example.com');
    expect(serialized).not.toContain('"id"');
    expect(serialized).not.toContain('jane.doe@example.com');
    expect(serialized).not.toContain('+1 202-555-0160');
  });

  it('uses the status progress when no GPS point exists', async () => {
    shipments.findOne.mockResolvedValue({
      id: 17,
      trackingNumber: 'TSL123456789012',
      status: ShipmentStatus.OUT_FOR_DELIVERY,
      serviceType: ServiceType.AIR,
      origin: 'Origin',
      originLat: 0,
      originLng: 0,
      destination: 'Destination',
      destLat: 1,
      destLng: 1,
      expectedDelivery: null,
      shipperName: 'Sender',
      shipperAddress: 'Sender address',
      shipperPhone: '5550100',
      shipperEmail: null,
      receiverName: 'Receiver',
      receiverAddress: 'Receiver address',
      receiverPhone: '5550101',
      receiverEmail: null,
      shipmentType: null,
      transportMode: null,
      packages: [],
      events: [],
    });
    locationPings.findOne.mockResolvedValue(null);

    await expect(service.track('TSL123456789012')).resolves.toMatchObject({
      progressPercentage: 90,
      latestLocation: null,
      shipper: { email: null },
      receiver: { email: null },
    });
  });

  it('uses the latest location and hold reason while a shipment is on hold', async () => {
    shipments.findOne.mockResolvedValue({
      id: 17,
      trackingNumber: 'TSL123456789012',
      status: ShipmentStatus.ON_HOLD,
      serviceType: ServiceType.ROAD,
      origin: 'Origin',
      originLat: 0,
      originLng: 0,
      destination: 'Destination',
      destLat: 0,
      destLng: 10,
      expectedDelivery: null,
      shipperName: 'Sender',
      shipperAddress: 'Sender address',
      shipperPhone: '5550100',
      shipperEmail: null,
      receiverName: 'Receiver',
      receiverAddress: 'Receiver address',
      receiverPhone: '5550101',
      receiverEmail: null,
      shipmentType: null,
      transportMode: null,
      packages: [],
      events: [
        { id: 55, status: ShipmentStatus.ON_HOLD, note: 'Customs inspection' },
        { id: 54, status: ShipmentStatus.IN_TRANSIT, note: null },
      ],
    });
    locationPings.findOne.mockImplementation(({ where }) =>
      where.source === LocationPingSource.REPORTED
        ? null
        : {
            id: 300,
            lat: 0,
            lng: 7,
            recordedAt: new Date('2026-01-03T00:00:00Z'),
            source: LocationPingSource.ESTIMATED,
          },
    );

    const result = await service.track('TSL123456789012');

    expect(result.progressPercentage).toBe(70);
    expect(result.holdReason).toBe('Customs inspection');
    expect(JSON.stringify(result)).not.toContain('"id"');
  });

  it('uses the previous status progress or zero when no location exists on hold', async () => {
    const heldShipment = {
      id: 17,
      trackingNumber: 'TSL123456789012',
      status: ShipmentStatus.ON_HOLD,
      serviceType: ServiceType.ROAD,
      origin: 'Origin',
      originLat: 0,
      originLng: 0,
      destination: 'Destination',
      destLat: 0,
      destLng: 10,
      expectedDelivery: null,
      shipperName: 'Sender',
      shipperAddress: 'Sender address',
      shipperPhone: '5550100',
      shipperEmail: null,
      receiverName: 'Receiver',
      receiverAddress: 'Receiver address',
      receiverPhone: '5550101',
      receiverEmail: null,
      shipmentType: null,
      transportMode: null,
      packages: [],
      events: [
        { status: ShipmentStatus.ON_HOLD, note: null },
        { status: ShipmentStatus.AT_HUB, note: null },
      ],
    };
    shipments.findOne.mockResolvedValue(heldShipment);
    locationPings.findOne.mockResolvedValue(null);

    await expect(service.track('TSL123456789012')).resolves.toMatchObject({
      progressPercentage: 60,
      holdReason: null,
    });

    heldShipment.events = [{ status: ShipmentStatus.ON_HOLD, note: null }];
    await expect(service.track('TSL123456789012')).resolves.toMatchObject({
      progressPercentage: 0,
      holdReason: null,
    });
  });

  it('returns at most 200 route points from oldest to newest without IDs', async () => {
    shipments.findOne.mockResolvedValue({ id: 17 });
    const oldest = new Date('2026-01-01T00:00:00Z');
    const newest = new Date('2026-01-03T00:00:00Z');
    locationPings.find.mockResolvedValue([
      { id: 3, lat: 3, lng: 3, recordedAt: newest },
      { id: 2, lat: 2, lng: 2, recordedAt: new Date('2026-01-02T00:00:00Z') },
      { id: 1, lat: 1, lng: 1, recordedAt: oldest },
    ]);

    const result = await service.getRoute('TSL123456789012');

    expect(locationPings.find).toHaveBeenCalledWith(
      expect.objectContaining({ take: 200 }),
    );
    expect(result).toEqual([
      { lat: 1, lng: 1, recordedAt: oldest },
      { lat: 2, lng: 2, recordedAt: new Date('2026-01-02T00:00:00Z') },
      { lat: 3, lng: 3, recordedAt: newest },
    ]);
    expect(JSON.stringify(result)).not.toContain('"id"');
  });

  it('returns the same generic 404 when a tracking number is unknown', async () => {
    shipments.findOne.mockResolvedValue(null);

    await expect(service.track('unknown')).rejects.toThrow(
      'Shipment not found',
    );
  });
});
