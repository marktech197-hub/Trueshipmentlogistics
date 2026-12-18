import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { ServiceType, ShipmentStatus } from '../../common/enums.js';
import { ShipmentEvent } from './shipment-event.entity.js';
import { ShipmentPackage } from './shipment-package.entity.js';

@Entity('shipments')
@Index('IDX_shipments_tracking_number', ['trackingNumber'], { unique: true })
@Index('IDX_shipments_created_at', ['createdAt'])
@Index('IDX_shipments_status', ['status'])
@Index('IDX_shipments_service_type', ['serviceType'])
export class Shipment {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 64 })
  trackingNumber!: string;

  @Column({
    type: 'enum',
    enum: ShipmentStatus,
    enumName: 'shipment_status',
    default: ShipmentStatus.PENDING,
  })
  status!: ShipmentStatus;

  @Column({
    type: 'enum',
    enum: ServiceType,
    enumName: 'service_type',
  })
  serviceType!: ServiceType;

  @Column({ type: 'varchar', length: 200 })
  shipperName!: string;

  @Column({ type: 'varchar', length: 500 })
  shipperAddress!: string;

  @Column({ type: 'varchar', length: 32 })
  shipperPhone!: string;

  @Column({ type: 'varchar', length: 320, nullable: true })
  shipperEmail!: string | null;

  @Column({ type: 'varchar', length: 200 })
  receiverName!: string;

  @Column({ type: 'varchar', length: 500 })
  receiverAddress!: string;

  @Column({ type: 'varchar', length: 32 })
  receiverPhone!: string;

  @Column({ type: 'varchar', length: 320, nullable: true })
  receiverEmail!: string | null;

  @Column({ type: 'varchar', length: 200 })
  origin!: string;

  @Column({ type: 'double precision' })
  originLat!: number;

  @Column({ type: 'double precision' })
  originLng!: number;

  @Column({ type: 'varchar', length: 200 })
  destination!: string;

  @Column({ type: 'double precision' })
  destLat!: number;

  @Column({ type: 'double precision' })
  destLng!: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  shipmentType!: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  transportMode!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  expectedDelivery!: Date | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  declaredValue!: string | null;

  @Column({ type: 'varchar', length: 3, nullable: true })
  currency!: string | null;

  @OneToMany(
    () => ShipmentPackage,
    (shipmentPackage) => shipmentPackage.shipment,
  )
  packages!: Relation<ShipmentPackage[]>;

  @OneToMany(() => ShipmentEvent, (event) => event.shipment)
  events!: Relation<ShipmentEvent[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
