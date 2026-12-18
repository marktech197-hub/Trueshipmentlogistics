import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { EmailLogStatus } from '../entities/email-log.entity.js';

export class ListEmailLogsQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ minimum: 1, description: 'Filter by shipment ID.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  shipmentId?: number;

  @ApiPropertyOptional({ enum: EmailLogStatus, enumName: 'EmailLogStatus' })
  @IsOptional()
  @IsEnum(EmailLogStatus)
  status?: EmailLogStatus;
}
