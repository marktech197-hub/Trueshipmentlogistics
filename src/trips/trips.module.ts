import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { LocationPing } from '../shipments/entities/location-ping.entity.js';
import { ShipmentLeg } from '../shipments/entities/shipment-leg.entity.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import { TrackingModule } from '../tracking/tracking.module.js';
import { TripsController } from './trips.controller.js';
import { TripsService } from './trips.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Shipment, LocationPing, ShipmentLeg]),
    AuthModule,
    TrackingModule,
  ],
  controllers: [TripsController],
  providers: [TripsService],
})
export class TripsModule {}
