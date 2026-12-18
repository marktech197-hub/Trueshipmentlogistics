import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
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
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiConflictResponse,
  ApiBadRequestResponse,
} from '@nestjs/swagger';
import { AdminGuard } from '../auth/admin.guard.js';
import { CreateShipmentEventDto } from './dto/create-shipment-event.dto.js';
import { CreateShipmentDto } from './dto/create-shipment.dto.js';
import { ListShipmentsQueryDto } from './dto/list-shipments-query.dto.js';
import { UpdateShipmentDto } from './dto/update-shipment.dto.js';
import { WaybillPdfService } from './waybill-pdf.service.js';
import { ShipmentsService } from './shipments.service.js';

@ApiTags('shipments')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller('shipments')
export class ShipmentsController {
  constructor(
    private readonly shipmentsService: ShipmentsService,
    private readonly waybillPdfService: WaybillPdfService,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Create shipment',
    description:
      'Creates a shipment, package list, unique tracking number, and initial pending status event in one transaction.',
  })
  @ApiBody({ type: CreateShipmentDto })
  @ApiCreatedResponse({ description: 'Shipment created.' })
  @ApiConflictResponse({
    description: 'A unique tracking number could not be allocated.',
  })
  @ApiBadRequestResponse({
    description: 'Shipment or package fields are invalid.',
  })
  create(@Body() dto: CreateShipmentDto) {
    return this.shipmentsService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List shipments',
    description:
      'Returns a paginated shipment list. Search matches tracking number, shipper name, or receiver name; optional filters match status and service type.',
  })
  @ApiOkResponse({ description: 'Paginated shipment list.' })
  findAll(@Query() query: ListShipmentsQueryDto) {
    return this.shipmentsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get shipment details',
    description:
      'Returns one shipment with its packages and status events. Internal IDs are only available in admin APIs.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Internal shipment ID.' })
  @ApiNotFoundResponse({ description: 'Shipment not found.' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.shipmentsService.findOne(id);
  }

  @Get(':id/waybill')
  @ApiOperation({
    summary: 'Download shipment waybill',
    description:
      'Returns an A4 printable PDF with barcode, QR code, route, parties, package table, and signature lines.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Internal shipment ID.' })
  @ApiProduces('application/pdf')
  async getWaybill(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<StreamableFile> {
    const shipment = await this.shipmentsService.findOne(id);
    const pdf = await this.waybillPdfService.generate(shipment);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="${shipment.trackingNumber}-waybill.pdf"`,
    });
  }

  @Get(':id/events')
  @ApiOperation({
    summary: 'Get shipment timeline',
    description: 'Returns status events ordered newest first.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Internal shipment ID.' })
  findEvents(@Param('id', ParseIntPipe) id: number) {
    return this.shipmentsService.findEvents(id);
  }

  @Post(':id/events')
  @ApiOperation({
    summary: 'Add shipment status event',
    description:
      'Atomically adds a timeline event and changes the shipment current status. The event is also published to the tracking room.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Internal shipment ID.' })
  @ApiBody({ type: CreateShipmentEventDto })
  addEvent(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateShipmentEventDto,
  ) {
    return this.shipmentsService.addEvent(id, dto);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update shipment',
    description:
      'Updates any supplied shipment fields. Supplying packages replaces the existing package list; declaredValue and currency must be supplied or removed together.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Internal shipment ID.' })
  @ApiBody({ type: UpdateShipmentDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateShipmentDto,
  ) {
    return this.shipmentsService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete shipment',
    description:
      'Deletes a shipment and its dependent events/packages. A shipment referenced by an invoice cannot be deleted.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Internal shipment ID.' })
  @ApiNoContentResponse({ description: 'Shipment deleted.' })
  @ApiConflictResponse({
    description:
      'Shipment has an invoice and is protected by foreign-key rules.',
  })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.shipmentsService.remove(id);
  }
}
