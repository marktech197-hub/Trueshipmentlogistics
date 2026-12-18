import { Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ShipmentPackageDto {
  @ApiProperty({ example: 'Business documents', maxLength: 500 })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  description!: string;

  @ApiProperty({
    type: Number,
    minimum: 1,
    maximum: 10000,
    example: 2,
    description: 'Number of units in this package line.',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  quantity!: number;

  @ApiProperty({
    example: 2.5,
    minimum: 0.001,
    maximum: 100000,
    description: 'Package weight in kilograms.',
  })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(100_000)
  weightKg!: number;

  @ApiPropertyOptional({
    type: Number,
    minimum: 0.01,
    maximum: 100000,
    example: 30,
    description: 'Optional package length in centimeters.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000)
  lengthCm?: number | null;

  @ApiPropertyOptional({
    type: Number,
    minimum: 0.01,
    maximum: 100000,
    example: 20,
    description: 'Optional package width in centimeters.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000)
  widthCm?: number | null;

  @ApiPropertyOptional({
    type: Number,
    minimum: 0.01,
    maximum: 100000,
    example: 10,
    description: 'Optional package height in centimeters.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000)
  heightCm?: number | null;
}
