import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import { ShipmentStatus } from '../common/enums.js';

export interface RealtimeShipmentEvent {
  trackingNumber: string;
  status: ShipmentStatus;
  location: string | null;
  note: string | null;
  createdAt: Date;
}

@Injectable()
export class ShipmentRealtimeEvents {
  private readonly newEventSubject = new Subject<RealtimeShipmentEvent>();

  readonly newEvent$ = this.newEventSubject.asObservable();

  publishNewEvent(event: RealtimeShipmentEvent): void {
    this.newEventSubject.next(event);
  }
}
