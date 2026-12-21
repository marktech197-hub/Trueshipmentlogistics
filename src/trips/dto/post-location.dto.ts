import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsLatitude,
  IsLongitude,
  IsInt,
  IsOptional,
  Min,
  Max,
  MaxLength,
  IsString,
  Matches,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class PostLocationDto {
  @ApiProperty({
    type: [String],
    minItems: 1,
    maxItems: 100,
    uniqueItems: true,
    example: ['42', '43'],
    description:
      'Internal shipment IDs eligible for live tracking. Send all active shipments visible from this phone.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(10, { each: true })
  @Matches(/^[1-9]\d*$/, { each: true })
  shipmentIds!: string[];

  @ApiProperty({
    type: Number,
    minimum: -90,
    maximum: 90,
    example: 5.6037,
    description: 'Current latitude between -90 and 90.',
  })
  @Type(() => Number)
  @IsLatitude()
  lat!: number;

  @ApiProperty({
    type: Number,
    minimum: -180,
    maximum: 180,
    example: -0.187,
    description: 'Current longitude between -180 and 180.',
  })
  @Type(() => Number)
  @IsLongitude()
  lng!: number;

  @ApiProperty({
    type: Number,
    minimum: 1,
    maximum: 43200,
    required: false,
    example: 90,
    description:
      'Optional travel duration in minutes. When supplied, starts a timed travel leg.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(43200)
  travelMinutes?: number;

  @ApiProperty({
    type: String,
    maxLength: 120,
    required: false,
    example: 'Accra depot',
    description: 'Optional label for the submitted destination.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;
}
