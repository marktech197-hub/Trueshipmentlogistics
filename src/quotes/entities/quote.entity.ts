import {
  CreateDateColumn,
  Column,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { QuoteStatus, ServiceType } from '../../common/enums.js';

@Entity('quotes')
@Index('IDX_quotes_created_at', ['createdAt'])
@Index('IDX_quotes_status', ['status'])
export class Quote {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 320 })
  email!: string;

  @Column({ type: 'varchar', length: 32 })
  phone!: string;

  @Column({
    type: 'enum',
    enum: ServiceType,
    enumName: 'service_type',
  })
  serviceType!: ServiceType;

  @Column({ type: 'text' })
  message!: string;

  @Column({
    type: 'enum',
    enum: QuoteStatus,
    enumName: 'quote_status',
    default: QuoteStatus.NEW,
  })
  status!: QuoteStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
