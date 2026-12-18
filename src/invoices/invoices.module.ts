import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import { InvoiceCounter } from './entities/invoice-counter.entity.js';
import { InvoiceItem } from './entities/invoice-item.entity.js';
import { Invoice } from './entities/invoice.entity.js';
import { InvoicePdfService } from './invoice-pdf.service.js';
import {
  InvoicesController,
  ShipmentInvoicesController,
} from './invoices.controller.js';
import { InvoicesService } from './invoices.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Invoice, InvoiceItem, InvoiceCounter, Shipment]),
    AuthModule,
  ],
  controllers: [InvoicesController, ShipmentInvoicesController],
  providers: [InvoicesService, InvoicePdfService],
  exports: [InvoicesService],
})
export class InvoicesModule {}
