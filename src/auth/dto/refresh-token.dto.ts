import { IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RefreshTokenDto {
  @ApiProperty({
    minLength: 64,
    maxLength: 64,
    description:
      'Opaque refresh token returned by login or the previous refresh request.',
  })
  @IsString()
  @MinLength(64)
  @MaxLength(64)
  refreshToken!: string;
}
