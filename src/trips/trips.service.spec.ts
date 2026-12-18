import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { ShipmentStatus } from '../common/enums.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import { TrackingGateway } from '../tracking/tracking.gateway.js';
import { TripsService } from './trips.service.js';

describe('TripsService', () => {
  let service: TripsService;
  let dataSource: { transaction: ReturnType<typeof vi.fn> };
  let shipmentRepository: Record<string, ReturnType<typeof vi.fn>>;
  let locationPingRepository: Record<string, ReturnType<typeof vi.fn>>;
  let trackingGateway: { publishLocationUpdate: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    shipmentRepository = { find: vi.fn() };
    locationPingRepository = {
      create: vi.fn((value: object) => value),
      save: vi.fn(async (pings: Array<Record<string, unknown>>) =>
        pings.map((ping, index) => ({ ...ping, id: index + 10 })),
      ),
    };
    const manager = {
      getRepository: vi.fn((entity: typeof Shipment) =>
        entity === Shipment ? shipmentRepository : locationPingRepository,
      ),
    };
    dataSource = {
      transaction: vi.fn(
        (work: (transactionManager: typeof manager) => Promise<unknown>) =>
          work(manager),
      ),
    };
    trackingGateway = { publishLocationUpdate: vi.fn() };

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

  it('saves and broadcasts a location for each eligible shipment in one transaction', async () => {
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
        expect.objectContaining({ shipmentId: 11, lat: 5.56, lng: -0.2 }),
        expect.objectContaining({ shipmentId: 12, lat: 5.56, lng: -0.2 }),
      ]),
    );
    expect(trackingGateway.publishLocationUpdate).toHaveBeenCalledTimes(2);
    expect(trackingGateway.publishLocationUpdate).toHaveBeenCalledWith(
      'TSL111111111111',
      expect.objectContaining({ lat: 5.56, lng: -0.2 }),
    );
    expect(result.updated).toBe(2);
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
});
