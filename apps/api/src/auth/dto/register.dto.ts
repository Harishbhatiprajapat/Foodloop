import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'operations@grandheritage.com', description: 'Official email address' })
  @IsEmail({}, { message: 'Invalid email address' })
  @IsNotEmpty({ message: 'Email is required' })
  email!: string;

  @ApiProperty({ example: 'SecurePass2026!', minLength: 8 })
  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  password!: string;

  @ApiProperty({ example: 'Chef Sunita Rao' })
  @IsString()
  @IsNotEmpty()
  fullName!: string;

  @ApiProperty({
    enum: ['DONOR', 'NGO', 'VOLUNTEER'],
    example: 'DONOR',
    description: 'Self-registration role (ADMIN accounts cannot be self-registered)',
  })
  @IsEnum(['DONOR', 'NGO', 'VOLUNTEER'], {
    message: 'Role must be DONOR, NGO, or VOLUNTEER',
  })
  role!: 'DONOR' | 'NGO' | 'VOLUNTEER';

  @ApiPropertyOptional({ example: '+91 98765 43210' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'The Grand Heritage Palace' })
  @IsOptional()
  @IsString()
  organizationName?: string;
}
