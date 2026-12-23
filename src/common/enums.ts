export enum UserRole {
  ADMIN = 'admin',
  USER = 'user',
}

export enum ServiceType {
  ROAD = 'road',
  AIR = 'air',
  SEA = 'sea',
  COURIER = 'courier',
}

export enum ShipmentStatus {
  PENDING = 'pending',
  PICKED_UP = 'picked_up',
  IN_TRANSIT = 'in_transit',
  AT_HUB = 'at_hub',
  CUSTOMS_REVIEW = 'customs_review',
  OUT_FOR_DELIVERY = 'out_for_delivery',
  DELIVERED = 'delivered',
  ON_HOLD = 'on_hold',
}

export enum LocationPingSource {
  REPORTED = 'reported',
  ESTIMATED = 'estimated',
}

export enum ShipmentLegMode {
  ROAD = 'road',
  AIR = 'air',
  SEA = 'sea',
  STRAIGHT = 'straight',
}

export enum ShipmentLegStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum InvoiceStatus {
  UNPAID = 'unpaid',
  PAID = 'paid',
  CANCELLED = 'cancelled',
}

export enum QuoteStatus {
  NEW = 'new',
  CONTACTED = 'contacted',
  CLOSED = 'closed',
}
