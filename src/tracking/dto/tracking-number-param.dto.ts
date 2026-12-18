import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class TrackingNumberParamDto {
  @ApiProperty({
    example: 'TSL123456789012',
    maxLength: 32,
    description: 'Unique public tracking number.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  trackingNumber!: string;
}
