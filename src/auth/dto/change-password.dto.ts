import { IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChangePasswordDto {
  @ApiProperty({
    format: 'password',
    maxLength: 128,
    description: 'The authenticated account current password.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  currentPassword!: string;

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
