import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { DonorCategory } from '@foodloop/shared-types';

export class CreateDonorProfileDto {
  @ApiProperty({ example: 'The Grand Heritage Palace' })
  @IsString()
  @IsNotEmpty()
  organizationName!: string;

  @ApiProperty({
    enum: ['HOTEL', 'RESTAURANT', 'HOSTEL', 'CAMPUS_MESS', 'CATERER', 'EVENT_ORGANIZER', 'BAKERY', 'SUPERMARKET'],
  })
  @IsEnum(['HOTEL', 'RESTAURANT', 'HOSTEL', 'CAMPUS_MESS', 'CATERER', 'EVENT_ORGANIZER', 'BAKERY', 'SUPERMARKET'])
  category!: DonorCategory;

  @ApiPropertyOptional({ example: 'FSSAI-12224027000101' })
  @IsOptional()
  @IsString()
  fssaiLicense?: string;

  @ApiPropertyOptional({ example: 'ISO 22000 certified hotel banquet kitchen' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'Bhawani Singh Road, C-Scheme, Jaipur' })
  @IsString()
  @IsNotEmpty()
  address!: string;

  @ApiProperty({ example: 26.8979 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({ example: 75.808 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  verificationDocumentUrls?: string[];
}

export class UpdateDonorProfileDto extends PartialType(CreateDonorProfileDto) {
  @ApiPropertyOptional({ example: true, description: 'Flag to resubmit rejected/updated credentials for Admin review' })
  @IsOptional()
  @IsBoolean()
  resubmitForVerification?: boolean;
}
