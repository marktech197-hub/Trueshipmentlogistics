import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, QueryFailedError, Repository } from 'typeorm';
import { InvoiceStatus } from '../common/enums.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import type { CreateInvoiceDto } from './dto/create-invoice.dto.js';
import type { ListInvoicesQueryDto } from './dto/list-invoices-query.dto.js';
import type { UpdateInvoiceDto } from './dto/update-invoice.dto.js';
import type { UpdateInvoiceStatusDto } from './dto/update-invoice-status.dto.js';
import { InvoiceItem } from './entities/invoice-item.entity.js';
import { Invoice } from './entities/invoice.entity.js';
import { calculateInvoiceTotals, formatInvoiceNumber } from './invoice.util.js';

@Injectable()
export class InvoicesService {
  constructor(
    @InjectRepository(Invoice)
    private readonly invoices: Repository<Invoice>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async createForShipment(
    shipmentId: number,
    dto: CreateInvoiceDto,
  ): Promise<Invoice> {
    this.validateDates(dto.issueDate, dto.dueDate);
    const totals = calculateInvoiceTotals(dto.items, dto.taxRate);
    const year = new Date(`${dto.issueDate}T00:00:00Z`).getUTCFullYear();

    try {
      return await this.dataSource.transaction(async (manager) => {
        const shipmentRepository = manager.getRepository(Shipment);
        const shipment = await shipmentRepository.findOne({
          where: { id: shipmentId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!shipment) {
          throw new NotFoundException('Shipment not found');
        }

        const existingInvoice = await manager
          .getRepository(Invoice)
          .findOneBy({ shipmentId });
        if (existingInvoice) {
          throw new ConflictException(
            'An invoice already exists for this shipment',
          );
        }

        const counterRows = (await manager.query(
          `INSERT INTO "invoice_counters" ("year", "lastValue")
           VALUES ($1, 1)
           ON CONFLICT ("year") DO UPDATE
             SET "lastValue" = "invoice_counters"."lastValue" + 1
           RETURNING "lastValue"`,
          [year],
        )) as Array<{ lastValue: number | string }>;
        const sequence = Number(counterRows[0]?.lastValue);
        if (!Number.isSafeInteger(sequence) || sequence < 1) {
          throw new Error('Failed to allocate an invoice number');
        }

        const invoiceRepository = manager.getRepository(Invoice);
        const invoice = await invoiceRepository.save(
          invoiceRepository.create({
            invoiceNumber: formatInvoiceNumber(year, sequence),
            shipmentId,
            issueDate: dto.issueDate.slice(0, 10),
            dueDate: dto.dueDate.slice(0, 10),
            currency: dto.currency,
            ...totals,
            status: InvoiceStatus.UNPAID,
            notes: dto.notes ?? null,
          }),
        );

        const itemRepository = manager.getRepository(InvoiceItem);
        invoice.items = await itemRepository.save(
          dto.items.map((item) =>
            itemRepository.create({
              invoiceId: invoice.id,
              description: item.description,
              quantity: item.quantity,
              unitPrice: item.unitPrice.toFixed(2),
            }),
          ),
        );
        invoice.shipment = shipment;
        return invoice;
      });
    } catch (error) {
      if (this.isShipmentInvoiceConflict(error)) {
        throw new ConflictException(
          'An invoice already exists for this shipment',
        );
      }
      throw error;
    }
  }

  async findAll(query: ListInvoicesQueryDto) {
    const queryBuilder = this.invoices
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.shipment', 'shipment');

    if (query.search?.trim()) {
      const search = `%${query.search.trim()}%`;
      queryBuilder.andWhere(
        new Brackets((where) => {
          where
            .where('invoice.invoiceNumber ILIKE :search', { search })
            .orWhere('shipment.trackingNumber ILIKE :search', { search });
        }),
      );
    }
    if (query.status) {
      queryBuilder.andWhere('invoice.status = :status', {
        status: query.status,
      });
    }

    const [data, total] = await queryBuilder
      .orderBy('invoice.createdAt', 'DESC')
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

  async findOne(id: number): Promise<Invoice> {
    const invoice = await this.invoices.findOne({
      where: { id },
      relations: { shipment: true, items: true },
      order: { items: { id: 'ASC' } },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    return invoice;
  }

  async update(id: number, dto: UpdateInvoiceDto): Promise<Invoice> {
    await this.dataSource.transaction(async (manager) => {
      const invoiceRepository = manager.getRepository(Invoice);
      const invoice = await invoiceRepository.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!invoice) {
        throw new NotFoundException('Invoice not found');
      }
      const currentItems = await manager
        .getRepository(InvoiceItem)
        .findBy({ invoiceId: id });

      const issueDate = dto.issueDate?.slice(0, 10) ?? invoice.issueDate;
      const dueDate = dto.dueDate?.slice(0, 10) ?? invoice.dueDate;
      this.validateDates(issueDate, dueDate);

      const items =
        dto.items ??
        currentItems.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
        }));
      const taxRate =
        dto.taxRate === undefined ? Number(invoice.taxRate) : dto.taxRate;
      const totals = calculateInvoiceTotals(items, taxRate);

      invoice.issueDate = issueDate;
      invoice.dueDate = dueDate;
      invoice.currency = dto.currency ?? invoice.currency;
      invoice.notes = dto.notes === undefined ? invoice.notes : dto.notes;
      Object.assign(invoice, totals);
      await invoiceRepository.save(invoice);

      if (dto.items !== undefined) {
        await manager.delete(InvoiceItem, { invoiceId: id });
        const itemRepository = manager.getRepository(InvoiceItem);
        invoice.items = await itemRepository.save(
          dto.items.map((item) =>
            itemRepository.create({
              invoiceId: id,
              description: item.description,
              quantity: item.quantity,
              unitPrice: item.unitPrice.toFixed(2),
            }),
          ),
        );
      }
    });
    return this.findOne(id);
  }

  async updateStatus(
    id: number,
    dto: UpdateInvoiceStatusDto,
  ): Promise<Invoice> {
    const result = await this.invoices.update({ id }, { status: dto.status });
    if (!result.affected) {
      throw new NotFoundException('Invoice not found');
    }
    return this.findOne(id);
  }

  private validateDates(issueDate: string, dueDate: string): void {
    if (dueDate.slice(0, 10) < issueDate.slice(0, 10)) {
      throw new BadRequestException('dueDate cannot be before issueDate');
    }
  }

  private isShipmentInvoiceConflict(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) {
      return false;
    }
    const driverError = error.driverError as {
      code?: string;
      constraint?: string;
    };
    return (
      driverError.code === '23505' &&
      driverError.constraint === 'IDX_invoices_shipment_id'
    );
  }
}
