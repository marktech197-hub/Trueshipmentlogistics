import { InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ServiceType, ShipmentStatus } from '../common/enums.js';
import { WaybillPdfService } from './waybill-pdf.service.js';
import type { Shipment } from './entities/shipment.entity.js';

describe('WaybillPdfService', () => {
  const shipment = {
    trackingNumber: 'TSL123456789012',
    createdAt: new Date('2026-12-17T10:00:00Z'),
    serviceType: ServiceType.ROAD,
    origin: 'Accra, Ghana',
    originLat: 5.56,
    originLng: -0.2,
    destination: 'Lagos, Nigeria',
    destLat: 6.45,
    destLng: 3.4,
    shipperName: 'Sender',
    shipperAddress: 'Sender address',
    shipperPhone: '+12025550100',
    shipperEmail: 'sender@example.com',
    receiverName: 'Receiver',
    receiverAddress: 'Receiver address',
    receiverPhone: '+12025550101',
    receiverEmail: 'receiver@example.com',
    shipmentType: 'Parcel',
    transportMode: 'Truck',
    status: ShipmentStatus.PENDING,
    packages: [
      {
        description: 'Documents',
        quantity: 1,
        weightKg: 0.5,
      },
    ],
  } as Shipment;

  it('creates an A4 PDF containing the waybill assets and shipment data', async () => {
    const service = new WaybillPdfService(
      new ConfigService({
        PUBLIC_SITE_URL: 'https://example.com',
        COMPANY_NAME: 'Trueshipmentlogistics',
      }),
    );

    const pdf = await service.generate(shipment);

    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1000);
  });

  it('requires a valid public site URL for the tracking QR code', async () => {
    const service = new WaybillPdfService(new ConfigService({}));

    await expect(service.generate(shipment)).rejects.toThrow(
      InternalServerErrorException,
    );
  });

  it('creates a waybill when shipper and receiver emails are missing', async () => {
    const service = new WaybillPdfService(
      new ConfigService({ PUBLIC_SITE_URL: 'https://example.com' }),
    );

    const pdf = await service.generate({
      ...shipment,
      shipperEmail: null,
      receiverEmail: null,
    });

    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
