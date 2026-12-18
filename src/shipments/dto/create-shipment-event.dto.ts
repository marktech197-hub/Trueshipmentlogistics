import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ShipmentStatus } from '../../common/enums.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateShipmentEventDto {
  @ApiProperty({
    enum: ShipmentStatus,
    enumName: 'ShipmentStatus',
    example: ShipmentStatus.IN_TRANSIT,
    description: 'Current shipment lifecycle status.',
  })
  @IsEnum(ShipmentStatus)
  status!: ShipmentStatus;

  @ApiPropertyOptional({
    example: 'Tema Logistics Hub, Ghana',
    maxLength: 200,
    nullable: true,
    description: 'Optional human-readable location for this event.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string | null;

  @ApiPropertyOptional({
    example: 'Shipment arrived at the sorting facility.',
    maxLength: 2000,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiPropertyOptional({
    type: Boolean,
    default: true,
    description: 'Send a status-update email to valid shipment contacts.',
  })
  @IsOptional()
  @IsBoolean()
  notifyCustomer = true;
}
