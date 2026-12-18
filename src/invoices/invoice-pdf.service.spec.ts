import { ConfigService } from '@nestjs/config';
import { InvoiceStatus, ServiceType, ShipmentStatus } from '../common/enums.js';
import { InvoicePdfService } from './invoice-pdf.service.js';
import type { Invoice } from './entities/invoice.entity.js';

describe('InvoicePdfService', () => {
  it('generates a valid PDF with invoice and shipment details', async () => {
    const service = new InvoicePdfService(
      new ConfigService({
        COMPANY_NAME: 'Trueshipmentlogistics',
        COMPANY_PAYMENT_DETAILS: 'Bank transfer details',
      }),
    );
    const invoice = {
      invoiceNumber: 'TSL-INV-2026-0001',
      issueDate: '2026-04-02',
      dueDate: '2026-04-30',
      currency: 'USD',
      subtotal: '40.50',
      taxRate: '5.50',
      taxAmount: '2.23',
      total: '42.73',
      status: InvoiceStatus.UNPAID,
      notes: 'Net 28 days',
      shipment: {
        trackingNumber: 'TSL123456789012',
        shipperName: 'Sender',
        shipperAddress: 'Sender address',
        shipperEmail: 'sender@example.com',
        serviceType: ServiceType.ROAD,
        status: ShipmentStatus.PENDING,
      },
      items: [
        {
          description: 'Freight service',
          quantity: 2,
          unitPrice: '20.25',
        },
      ],
    } as Invoice;

    const pdf = await service.generate(invoice);

    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(500);
  });

  it('generates a PDF when the shipper email is missing', async () => {
    const service = new InvoicePdfService(new ConfigService({}));
    const invoice = {
      invoiceNumber: 'TSL-INV-2026-0001',
      issueDate: '2026-04-02',
      dueDate: '2026-04-30',
      currency: 'USD',
      subtotal: '40.50',
      taxRate: '5.50',
      taxAmount: '2.23',
      total: '42.73',
      status: InvoiceStatus.UNPAID,
      shipment: {
        trackingNumber: 'TSL123456789012',
        shipperName: 'Sender',
        shipperAddress: 'Sender address',
        shipperEmail: null,
        serviceType: ServiceType.ROAD,
        status: ShipmentStatus.PENDING,
      },
      items: [],
    } as Invoice;

    const pdf = await service.generate(invoice);

    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
