import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { FoodCategory } from '@foodloop/shared-types';

export class CreateNgoProfileDto {
  @ApiProperty({ example: 'Asha Community Shelter Foundation' })
  @IsString()
  @IsNotEmpty()
  organizationName!: string;

  @ApiProperty({ example: 'NGO/REG/2021/84920' })
  @IsString()
  @IsNotEmpty()
  registrationNumber!: string;

  @ApiPropertyOptional({ example: 'RJ/2021/028491' })
  @IsOptional()
  @IsString()
  darpanId?: string;

  @ApiPropertyOptional({ example: 'Community nutrition shelter serving vulnerable families' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 120, description: 'Daily meal intake capacity' })
  @IsInt()
  @Min(1)
  beneficiaryCount!: number;

  @ApiPropertyOptional({ example: 10, description: 'Service coverage radius in km' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(200)
  serviceRadiusKm?: number = 10;

  @ApiProperty({ example: ['COOKED_MEALS', 'BAKERY'] })
  @IsArray()
  foodRequirements!: FoodCategory[];

  @ApiProperty({ example: 'Subhash Marg, C-Scheme, Jaipur' })
  @IsString()
  @IsNotEmpty()
  address!: string;

  @ApiProperty({ example: 26.911 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({ example: 75.801 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  verificationDocumentUrls?: string[];
}

export class UpdateNgoProfileDto extends PartialType(CreateNgoProfileDto) {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  resubmitForVerification?: boolean;
}
