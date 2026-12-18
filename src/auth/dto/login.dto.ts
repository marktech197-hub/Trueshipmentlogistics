import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({
    example: 'admin@trueshipmentlogistics.com',
    description: 'The admin account email address.',
  })
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiProperty({
    format: 'password',
    minLength: 1,
    maxLength: 128,
    description: 'The account password.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}
