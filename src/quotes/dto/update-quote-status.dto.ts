import { IsEnum } from 'class-validator';
import { QuoteStatus } from '../../common/enums.js';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateQuoteStatusDto {
  @ApiProperty({
    enum: QuoteStatus,
    enumName: 'QuoteStatus',
    example: QuoteStatus.CONTACTED,
    description: 'Administrative follow-up status for the quote request.',
  })
  @IsEnum(QuoteStatus)
  status!: QuoteStatus;
}
