import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { InvoiceStatus } from '../../common/enums.js';
import { Shipment } from '../../shipments/entities/shipment.entity.js';
import { InvoiceItem } from './invoice-item.entity.js';

@Entity('invoices')
@Index('IDX_invoices_number', ['invoiceNumber'], { unique: true })
@Index('IDX_invoices_shipment_id', ['shipmentId'], { unique: true })
@Index('IDX_invoices_created_at', ['createdAt'])
export class Invoice {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 32 })
  invoiceNumber!: string;

  @Column({ type: 'integer' })
  shipmentId!: number;

  @OneToOne(() => Shipment, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'shipmentId' })
  shipment!: Relation<Shipment>;

  @Column({ type: 'date' })
  issueDate!: string;

  @Column({ type: 'date' })
  dueDate!: string;

  @Column({ type: 'varchar', length: 3 })
  currency!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  subtotal!: string;

  @Column({ type: 'numeric', precision: 5, scale: 2 })
  taxRate!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  taxAmount!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  total!: string;

  @Column({
    type: 'enum',
    enum: InvoiceStatus,
    enumName: 'invoice_status',
    default: InvoiceStatus.UNPAID,
  })
  status!: InvoiceStatus;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @OneToMany(() => InvoiceItem, (item) => item.invoice)
  items!: Relation<InvoiceItem[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
