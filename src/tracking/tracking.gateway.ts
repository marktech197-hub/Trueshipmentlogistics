import {
  Logger,
  OnModuleDestroy,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { SkipThrottle } from '@nestjs/throttler';
import type { Namespace, Socket } from 'socket.io';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Subscription } from 'rxjs';
import { Public } from '../auth/public.decorator.js';
import { ShipmentRealtimeEvents } from '../shipments/shipment-realtime-events.service.js';
import { Shipment } from '../shipments/entities/shipment.entity.js';
import { SubscribeTrackingDto } from './dto/subscribe-tracking.dto.js';

const socketCorsOrigin = (
  origin: string | undefined,
  callback: (error: Error | null, allowed?: boolean) => void,
): void => {
  const allowedOrigins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  callback(null, !origin || allowedOrigins.includes(origin));
};

@Public()
@SkipThrottle()
@WebSocketGateway({
  namespace: '/tracking',
  cors: { origin: socketCorsOrigin, credentials: true },
})
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: true,
  }),
)
export class TrackingGateway
  implements OnGatewayInit<Namespace>, OnModuleDestroy
{
  @WebSocketServer()
  private server!: Namespace;

  private readonly logger = new Logger(TrackingGateway.name);
  private eventSubscription?: Subscription;

  constructor(
    @InjectRepository(Shipment)
    private readonly shipments: Repository<Shipment>,
    private readonly shipmentEvents: ShipmentRealtimeEvents,
  ) {}

  afterInit(server: Namespace): void {
    this.server = server;
    this.eventSubscription = this.shipmentEvents.newEvent$.subscribe(
      (event) => {
        this.server.to(event.trackingNumber).emit('event:new', {
          status: event.status,
          location: event.location,
          note: event.note,
          createdAt: event.createdAt,
        });
      },
    );
  }

  onModuleDestroy(): void {
    this.eventSubscription?.unsubscribe();
  }

  @SubscribeMessage('subscribe')
  async subscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() dto: SubscribeTrackingDto,
  ): Promise<void> {
    const shipment = await this.shipments.findOne({
      where: { trackingNumber: dto.trackingNumber },
      select: { id: true, trackingNumber: true },
    });
    if (!shipment) {
      throw new WsException('Tracking number not found');
    }

    await client.join(shipment.trackingNumber);
    client.emit('subscribed', { trackingNumber: shipment.trackingNumber });
    this.logger.debug('Client subscribed to shipment tracking room');
  }

  publishLocationUpdate(
    trackingNumber: string,
    location: { lat: number; lng: number; recordedAt: Date },
  ): void {
    this.server.to(trackingNumber).emit('location:update', location);
  }
}
