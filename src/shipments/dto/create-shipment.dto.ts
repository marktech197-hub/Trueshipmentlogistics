import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ServiceType } from '../../common/enums.js';
import { ShipmentPackageDto } from './shipment-package.dto.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateShipmentDto {
  @ApiProperty({
    enum: ServiceType,
    enumName: 'ServiceType',
    example: ServiceType.ROAD,
    description: 'Logistics service used for this shipment.',
  })
  @IsEnum(ServiceType)
  serviceType!: ServiceType;

  @ApiProperty({ example: 'Accra Trading Ltd', maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  shipperName!: string;

  @ApiProperty({ example: '12 Liberation Road, Accra, Ghana', maxLength: 500 })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  shipperAddress!: string;

  @ApiProperty({ example: '+233201234567', minLength: 3, maxLength: 32 })
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  shipperPhone!: string;

  @ApiPropertyOptional({
    example: 'sender@example.com',
    maxLength: 320,
    nullable: true,
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  shipperEmail?: string | null;

  @ApiProperty({ example: 'Lagos Retail Ltd', maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  receiverName!: string;

  @ApiProperty({ example: '25 Marina, Lagos, Nigeria', maxLength: 500 })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  receiverAddress!: string;

  @ApiProperty({ example: '+2348012345678', minLength: 3, maxLength: 32 })
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  receiverPhone!: string;

  @ApiPropertyOptional({
    example: 'receiver@example.com',
    maxLength: 320,
    nullable: true,
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  receiverEmail?: string | null;

  @ApiProperty({ example: 'Accra, Ghana', maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  origin!: string;

  @ApiProperty({ type: Number, minimum: -90, maximum: 90, example: 5.6037 })
  @Type(() => Number)
  @IsLatitude()
  originLat!: number;

  @ApiProperty({ type: Number, minimum: -180, maximum: 180, example: -0.187 })
  @Type(() => Number)
  @IsLongitude()
  originLng!: number;

  @ApiProperty({ example: 'Lagos, Nigeria', maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  destination!: string;

  @ApiProperty({ type: Number, minimum: -90, maximum: 90, example: 6.5244 })
  @Type(() => Number)
  @IsLatitude()
  destLat!: number;

  @ApiProperty({ type: Number, minimum: -180, maximum: 180, example: 3.3792 })
  @Type(() => Number)
  @IsLongitude()
  destLng!: number;

  @ApiPropertyOptional({ example: 'Parcel', maxLength: 100, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  shipmentType?: string | null;

  @ApiPropertyOptional({ example: 'Truck', maxLength: 100, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  transportMode?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    example: '2026-12-25T12:00:00.000Z',
    nullable: true,
  })
  @IsOptional()
  @IsDateString()
  expectedDelivery?: string | null;

  @ApiPropertyOptional({
    type: Boolean,
    default: true,
    description: 'Send shipment-created notification emails to valid contacts.',
  })
  @IsOptional()
  @IsBoolean()
  notifyCustomer = true;

  @ApiPropertyOptional({
    type: Number,
    minimum: 0,
    maximum: 9999999999.99,
    example: 2500,
    nullable: true,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9_999_999_999.99)
  declaredValue?: number | null;

  @ApiPropertyOptional({
    example: 'USD',
    nullable: true,
    description: 'Three-letter ISO currency code. Required with declaredValue.',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency?: string | null;

  @ApiProperty({
    type: [ShipmentPackageDto],
    minItems: 1,
    maxItems: 100,
    description: 'Packages contained in this shipment.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ShipmentPackageDto)
  packages!: ShipmentPackageDto[];
}
