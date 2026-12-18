import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { ShipmentEvent } from './entities/shipment-event.entity.js';
import { ShipmentPackage } from './entities/shipment-package.entity.js';
import { Shipment } from './entities/shipment.entity.js';
import { ShipmentsController } from './shipments.controller.js';
import { ShipmentsService } from './shipments.service.js';
import { ShipmentRealtimeEvents } from './shipment-realtime-events.service.js';
import { WaybillPdfService } from './waybill-pdf.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Shipment, ShipmentPackage, ShipmentEvent]),
    AuthModule,
  ],
  controllers: [ShipmentsController],
  providers: [ShipmentsService, ShipmentRealtimeEvents, WaybillPdfService],
  exports: [ShipmentsService, ShipmentRealtimeEvents],
})
export class ShipmentsModule {}
