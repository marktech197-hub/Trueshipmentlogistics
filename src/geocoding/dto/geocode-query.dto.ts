import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class GeocodeQueryDto {
  @ApiProperty({ example: 'Accra, Ghana', maxLength: 200 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  q!: string;
}
