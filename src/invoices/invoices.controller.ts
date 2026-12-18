import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiParam,
  ApiBody,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiConflictResponse,
  ApiBadRequestResponse,
} from '@nestjs/swagger';
import { AdminGuard } from '../auth/admin.guard.js';
import { CreateInvoiceDto } from './dto/create-invoice.dto.js';
import { ListInvoicesQueryDto } from './dto/list-invoices-query.dto.js';
import { UpdateInvoiceDto } from './dto/update-invoice.dto.js';
import { UpdateInvoiceStatusDto } from './dto/update-invoice-status.dto.js';
import { InvoicePdfService } from './invoice-pdf.service.js';
import { InvoicesService } from './invoices.service.js';

@ApiTags('invoices')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller('invoices')
export class InvoicesController {
  constructor(
    private readonly invoicesService: InvoicesService,
    private readonly invoicePdfService: InvoicePdfService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List invoices',
    description:
      'Returns paginated invoices. Search matches invoice number or shipment tracking number and status is an exact filter.',
  })
  @ApiOkResponse({ description: 'Paginated invoice list.' })
  findAll(@Query() query: ListInvoicesQueryDto) {
    return this.invoicesService.findAll(query);
  }

  @Get(':id/pdf')
  @ApiOperation({
    summary: 'Download invoice PDF',
    description: 'Returns an A4 PDF invoice for the specified invoice ID.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Internal invoice ID.' })
  @ApiProduces('application/pdf')
  async getPdf(@Param('id', ParseIntPipe) id: number): Promise<StreamableFile> {
    const invoice = await this.invoicesService.findOne(id);
    const pdf = await this.invoicePdfService.generate(invoice);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="${invoice.invoiceNumber}.pdf"`,
    });
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get invoice',
    description: 'Returns one invoice with shipment and line-item details.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Internal invoice ID.' })
  @ApiNotFoundResponse({ description: 'Invoice not found.' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.invoicesService.findOne(id);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Update invoice status',
    description: 'Changes the invoice between unpaid, paid, and cancelled.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Internal invoice ID.' })
  @ApiBody({ type: UpdateInvoiceStatusDto })
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateInvoiceStatusDto,
  ) {
    return this.invoicesService.updateStatus(id, dto);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update invoice',
    description:
      'Updates supplied invoice fields, replaces line items when items is supplied, and recalculates subtotal, tax, and total.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Internal invoice ID.' })
  @ApiBody({ type: UpdateInvoiceDto })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateInvoiceDto) {
    return this.invoicesService.update(id, dto);
  }
}

@ApiTags('invoices')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller('shipments')
export class ShipmentInvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Post(':id/invoice')
  @ApiOperation({
    summary: 'Create shipment invoice',
    description:
      'Creates a sequential yearly invoice for exactly one shipment. The shipment can have only one invoice.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Internal shipment ID.' })
  @ApiBody({ type: CreateInvoiceDto })
  @ApiCreatedResponse({ description: 'Invoice and line items created.' })
  @ApiConflictResponse({ description: 'This shipment already has an invoice.' })
  @ApiNotFoundResponse({ description: 'Shipment not found.' })
  @ApiBadRequestResponse({
    description: 'Dates, currency, tax, or line items are invalid.',
  })
  createForShipment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateInvoiceDto,
  ) {
    return this.invoicesService.createForShipment(id, dto);
  }
}
