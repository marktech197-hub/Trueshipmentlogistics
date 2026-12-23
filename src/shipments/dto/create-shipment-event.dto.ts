import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
  Validate,
} from 'class-validator';
import { ShipmentStatus } from '../../common/enums.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

@ValidatorConstraint({ name: 'holdReason', async: false })
class HoldReasonConstraint implements ValidatorConstraintInterface {
  validate(_status: unknown, args: ValidationArguments): boolean {
    const event = args.object as { status?: ShipmentStatus; note?: unknown };
    if (event.status !== ShipmentStatus.ON_HOLD) {
      return true;
    }

    return (
      typeof event.note === 'string' &&
      event.note.trim().length >= 5 &&
      event.note.length <= 500
    );
  }

  defaultMessage(): string {
    return 'Please give the reason for the hold';
  }
}

export class CreateShipmentEventDto {
  @ApiProperty({
    enum: ShipmentStatus,
    enumName: 'ShipmentStatus',
    example: ShipmentStatus.ON_HOLD,
    description: 'Current shipment lifecycle status.',
  })
  @IsEnum(ShipmentStatus)
  @Validate(HoldReasonConstraint)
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
    description:
      'For on_hold, required (5-500 characters) and used as the hold reason.',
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
