import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { InvoiceItemDto } from './invoice-item.dto.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateInvoiceDto {
  @ApiProperty({
    type: String,
    format: 'date',
    example: '2026-12-18',
    description: 'Invoice issue date in ISO YYYY-MM-DD format.',
  })
  @IsDateString()
  issueDate!: string;

  @ApiProperty({
    type: String,
    format: 'date',
    example: '2027-01-17',
    description: 'Payment due date; cannot be earlier than issueDate.',
  })
  @IsDateString()
  dueDate!: string;

  @ApiProperty({
    example: 'USD',
    description: 'Three-letter uppercase ISO 4217 currency code.',
  })
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @ApiProperty({ type: [InvoiceItemDto], minItems: 1, maxItems: 100 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemDto)
  items!: InvoiceItemDto[];

  @ApiProperty({
    type: Number,
    minimum: 0,
    maximum: 100,
    example: 7.5,
    description: 'Tax percentage applied to the subtotal.',
  })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  taxRate!: number;

  @ApiPropertyOptional({
    example: 'Net 30 days',
    maxLength: 2000,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
