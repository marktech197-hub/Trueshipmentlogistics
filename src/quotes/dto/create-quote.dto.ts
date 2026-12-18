import {
  IsEmail,
  IsEnum,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ServiceType } from '../../common/enums.js';
import { ApiProperty } from '@nestjs/swagger';

export class CreateQuoteDto {
  @ApiProperty({ example: 'Jane Customer', maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @ApiProperty({ example: 'jane@example.com', maxLength: 320 })
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiProperty({ example: '+12025550100', minLength: 3, maxLength: 32 })
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  phone!: string;

  @ApiProperty({
    enum: ServiceType,
    enumName: 'ServiceType',
    example: ServiceType.ROAD,
  })
  @IsEnum(ServiceType)
  serviceType!: ServiceType;

  @ApiProperty({
    example: 'Please quote for 20 kg of documents from Accra to Lagos.',
    minLength: 1,
    maxLength: 5000,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  message!: string;
}
