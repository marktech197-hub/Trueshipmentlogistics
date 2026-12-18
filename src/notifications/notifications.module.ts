import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { MailModule } from '../mail/mail.module.js';
import { ShipmentEvent } from '../shipments/entities/shipment-event.entity.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import { EmailLog } from './entities/email-log.entity.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([EmailLog, Shipment, ShipmentEvent]),
    AuthModule,
    MailModule,
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService],
})
export class NotificationsModule {}
