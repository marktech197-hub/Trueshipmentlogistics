import { IsEnum } from 'class-validator';
import { InvoiceStatus } from '../../common/enums.js';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateInvoiceStatusDto {
  @ApiProperty({
    enum: InvoiceStatus,
    enumName: 'InvoiceStatus',
    example: InvoiceStatus.PAID,
    description: 'Invoice payment lifecycle status.',
  })
  @IsEnum(InvoiceStatus)
  status!: InvoiceStatus;
}
