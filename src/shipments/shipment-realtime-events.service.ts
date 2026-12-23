import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import { LocationPingSource, ShipmentStatus } from '../common/enums.js';

export interface RealtimeShipmentEvent {
  trackingNumber: string;
  status: ShipmentStatus;
  location: string | null;
  note: string | null;
  createdAt: Date;
}

export interface RealtimeLegCancelledEvent {
  trackingNumber: string;
  latestLocation: {
    lat: number;
    lng: number;
    recordedAt: Date;
    source: LocationPingSource;
  };
}

@Injectable()
export class ShipmentRealtimeEvents {
  private readonly newEventSubject = new Subject<RealtimeShipmentEvent>();
  private readonly legCancelledSubject =
    new Subject<RealtimeLegCancelledEvent>();

  readonly newEvent$ = this.newEventSubject.asObservable();
  readonly legCancelled$ = this.legCancelledSubject.asObservable();

  publishNewEvent(event: RealtimeShipmentEvent): void {
    this.newEventSubject.next(event);
  }

  publishLegCancelled(event: RealtimeLegCancelledEvent): void {
    this.legCancelledSubject.next(event);
  }
}
