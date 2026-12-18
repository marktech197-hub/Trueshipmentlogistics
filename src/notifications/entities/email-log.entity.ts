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
import { Shipment } from '../../shipments/entities/shipment.entity.js';

export enum EmailLogType {
  SHIPMENT_CREATED = 'shipment_created',
  STATUS_CHANGED = 'status_changed',
}

export enum EmailLogStatus {
  QUEUED = 'queued',
  SENT = 'sent',
  FAILED = 'failed',
}

@Entity('email_logs')
@Index('IDX_email_logs_shipment_created_at', ['shipmentId', 'createdAt'])
@Index('IDX_email_logs_status_created_at', ['status', 'createdAt'])
export class EmailLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'integer' })
  shipmentId!: number;

  @ManyToOne(() => Shipment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'shipmentId' })
  shipment!: Relation<Shipment>;

  @Column({ type: 'varchar', length: 32 })
  type!: EmailLogType;

  @Column({ type: 'varchar', length: 320 })
  toAddress!: string;

  @Column({ type: 'varchar', length: 500 })
  subject!: string;

  @Column({ type: 'varchar', length: 16, default: EmailLogStatus.QUEUED })
  status!: EmailLogStatus;

  @Column({ type: 'text', nullable: true })
  error!: string | null;

  @Column({ type: 'integer', default: 0 })
  attempts!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  sentAt!: Date | null;
}
