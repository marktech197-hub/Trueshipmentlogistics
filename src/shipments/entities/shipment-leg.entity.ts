import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { ShipmentLegMode, ShipmentLegStatus } from '../../common/enums.js';
import { Shipment } from './shipment.entity.js';

export type RoutePoint = [number, number];

@Entity('shipment_legs')
@Index('IDX_shipment_legs_shipment_status', ['shipmentId', 'status'])
export class ShipmentLeg {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'integer' })
  shipmentId!: number;

  @ManyToOne(() => Shipment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'shipmentId' })
  shipment!: Relation<Shipment>;

  @Column({ type: 'double precision' })
  fromLat!: number;

  @Column({ type: 'double precision' })
  fromLng!: number;

  @Column({ type: 'double precision' })
  toLat!: number;

  @Column({ type: 'double precision' })
  toLng!: number;

  @Column({ type: 'varchar', length: 120, nullable: true })
  fromLabel!: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  toLabel!: string | null;

  @Column({ type: 'timestamptz' })
  startedAt!: Date;

  @Column({ type: 'timestamptz' })
  arriveAt!: Date;

  @Column({
    type: 'enum',
    enum: ShipmentLegMode,
    enumName: 'shipment_leg_mode',
  })
  mode!: ShipmentLegMode;

  @Column({ type: 'jsonb' })
  route!: RoutePoint[];

  @Column({
    type: 'enum',
    enum: ShipmentLegStatus,
    enumName: 'shipment_leg_status',
    default: ShipmentLegStatus.ACTIVE,
  })
  status!: ShipmentLegStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
