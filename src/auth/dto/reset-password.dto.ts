import { IsHexadecimal, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResetPasswordDto {
  @ApiProperty({
    minLength: 64,
    maxLength: 64,
    description:
      '64-character hexadecimal password-reset token from the emailed URL.',
  })
  @IsString()
  @IsHexadecimal()
  @MinLength(64)
  @MaxLength(64)
  token!: string;

  @ApiProperty({
    format: 'password',
    minLength: 10,
    maxLength: 72,
    description: 'New password with at least 10 characters.',
  })
  @IsString()
  @MinLength(10)
  @MaxLength(72)
  newPassword!: string;
}
