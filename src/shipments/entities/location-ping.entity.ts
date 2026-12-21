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
import { LocationPingSource } from '../../common/enums.js';
import { Shipment } from './shipment.entity.js';

@Entity('location_pings')
@Index('IDX_location_pings_shipment_recorded_at', ['shipmentId', 'recordedAt'])
export class LocationPing {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'integer' })
  shipmentId!: number;

  @ManyToOne(() => Shipment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'shipmentId' })
  shipment!: Relation<Shipment>;

  @Column({ type: 'double precision' })
  lat!: number;

  @Column({ type: 'double precision' })
  lng!: number;

  @Column({
    type: 'enum',
    enum: LocationPingSource,
    enumName: 'location_ping_source',
    default: LocationPingSource.REPORTED,
  })
  source!: LocationPingSource;

  @CreateDateColumn({ type: 'timestamptz' })
  recordedAt!: Date;
}
