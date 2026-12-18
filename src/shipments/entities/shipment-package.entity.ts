import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Shipment } from './shipment.entity.js';

@Entity('shipment_packages')
export class ShipmentPackage {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'integer' })
  shipmentId!: number;

  @ManyToOne(() => Shipment, (shipment) => shipment.packages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'shipmentId' })
  shipment!: Relation<Shipment>;

  @Column({ type: 'varchar', length: 500 })
  description!: string;

  @Column({ type: 'integer' })
  quantity!: number;

  @Column({ type: 'double precision' })
  weightKg!: number;

  @Column({ type: 'double precision', nullable: true })
  lengthCm!: number | null;

  @Column({ type: 'double precision', nullable: true })
  widthCm!: number | null;

  @Column({ type: 'double precision', nullable: true })
  heightCm!: number | null;
}
