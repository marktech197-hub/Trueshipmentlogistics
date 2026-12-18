import type { ShipmentEvent } from '../shipments/entities/shipment-event.entity.js';
import type { Shipment } from '../shipments/entities/shipment.entity.js';

export interface ShipmentNotificationEvent {
  shipment: Shipment;
  event: ShipmentEvent;
  notifyCustomer: boolean;
}
