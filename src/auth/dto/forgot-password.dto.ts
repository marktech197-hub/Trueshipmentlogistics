import { IsEmail, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ForgotPasswordDto {
  @ApiProperty({
    example: 'admin@trueshipmentlogistics.com',
    description: 'Account email to receive a password-reset link if it exists.',
  })
  @IsEmail()
  @MaxLength(320)
  email!: string;
}
