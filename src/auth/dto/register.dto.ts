import {
  IsEmail,
  IsEnum,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { UserRole } from '../../common/enums.js';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({ example: 'admin@trueshipmentlogistics.com' })
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiProperty({
    format: 'password',
    minLength: 10,
    maxLength: 72,
    description: 'Account password; use at least 10 characters.',
  })
  @IsString()
  @MinLength(10)
  @MaxLength(72)
  password!: string;

  @ApiProperty({
    enum: UserRole,
    enumName: 'UserRole',
    example: UserRole.ADMIN,
    description:
      'The account role. Only the admin role is valid for logistics operations.',
  })
  @IsEnum(UserRole)
  role!: UserRole;
}
