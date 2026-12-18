import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { QuoteStatus } from '../../common/enums.js';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ListQuotesQueryDto {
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

  @ApiPropertyOptional({
    enum: QuoteStatus,
    enumName: 'QuoteStatus',
    description: 'Filter by administrative follow-up status.',
  })
  @IsOptional()
  @IsEnum(QuoteStatus)
  status?: QuoteStatus;
}
