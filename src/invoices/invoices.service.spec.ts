import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { InvoiceStatus } from '../common/enums.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import { InvoiceItem } from './entities/invoice-item.entity.js';
import { Invoice } from './entities/invoice.entity.js';
import { InvoicesService } from './invoices.service.js';

describe('InvoicesService', () => {
  let service: InvoicesService;
  let dataSource: { transaction: ReturnType<typeof vi.fn> };
  let invoiceRepository: Record<string, ReturnType<typeof vi.fn>>;
  let invoiceItemRepository: Record<string, ReturnType<typeof vi.fn>>;
  let shipmentRepository: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    invoiceRepository = {
      findOneBy: vi.fn().mockResolvedValue(null),
      create: vi.fn((value: object) => value),
      save: vi.fn(async (value: object) => ({ ...value, id: 9 })),
    };
    invoiceItemRepository = {
      create: vi.fn((value: object) => value),
      save: vi.fn(async (values: object[]) => values),
    };
    shipmentRepository = {
      findOne: vi.fn().mockResolvedValue({
        id: 4,
        trackingNumber: 'TSL123456789012',
      }),
    };
    const manager = {
      getRepository: vi.fn((entity: typeof Invoice) => {
        if (entity === Invoice) return invoiceRepository;
        if (entity === InvoiceItem) return invoiceItemRepository;
        if (entity === Shipment) return shipmentRepository;
        throw new Error('Unexpected entity repository');
      }),
      query: vi.fn().mockResolvedValue([{ lastValue: 1 }]),
    };
    dataSource = {
      transaction: vi.fn(
        (work: (transactionManager: typeof manager) => Promise<unknown>) =>
          work(manager),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InvoicesService,
        { provide: getRepositoryToken(Invoice), useValue: invoiceRepository },
        { provide: getDataSourceToken(), useValue: dataSource },
      ],
    }).compile();

    service = module.get(InvoicesService);
  });

  it('creates a uniquely numbered invoice with line items in one transaction', async () => {
    const invoice = await service.createForShipment(4, {
      issueDate: '2026-04-02',
      dueDate: '2026-04-30',
      currency: 'USD',
      items: [
        { description: 'Freight service', quantity: 2, unitPrice: 20.25 },
      ],
      taxRate: 5.5,
      notes: 'Net 28 days',
    });

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(invoice.invoiceNumber).toBe('TSL-INV-2026-0001');
    expect(invoice.status).toBe(InvoiceStatus.UNPAID);
    expect(invoice.subtotal).toBe('40.50');
    expect(invoice.taxAmount).toBe('2.23');
    expect(invoice.total).toBe('42.73');
    expect(invoiceItemRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({
        invoiceId: 9,
        description: 'Freight service',
        unitPrice: '20.25',
      }),
    ]);
  });
});
