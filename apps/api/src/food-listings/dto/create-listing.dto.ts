import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
} from 'class-validator';
import { DietaryTag, FoodCategory, StorageRequirement } from '@foodloop/shared-types';

export class CreateFoodListingDto {
  @ApiProperty({ example: 'Buffet Surplus - Gourmet Rice & Veg Curries' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({ example: 'Steam table preserved banquet food prepared under HACCP hygiene guidelines.' })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiProperty({ enum: ['COOKED_MEALS', 'BAKERY', 'RAW_PRODUCE', 'PACKAGED_GOODS', 'DAIRY', 'BEVERAGES'] })
  @IsEnum(['COOKED_MEALS', 'BAKERY', 'RAW_PRODUCE', 'PACKAGED_GOODS', 'DAIRY', 'BEVERAGES'])
  category!: FoodCategory;

  @ApiPropertyOptional({ example: 'Rice & Curry' })
  @IsOptional()
  @IsString()
  foodType?: string;

  @ApiPropertyOptional({ example: ['VEGETARIAN', 'HALAL'] })
  @IsOptional()
  @IsArray()
  dietaryTags?: DietaryTag[] = [];

  @ApiProperty({ enum: ['HOT_HOLDING', 'REFRIGERATED', 'FROZEN', 'ROOM_TEMPERATURE'] })
  @IsEnum(['HOT_HOLDING', 'REFRIGERATED', 'FROZEN', 'ROOM_TEMPERATURE'])
  storageRequirement!: StorageRequirement;

  @ApiProperty({ example: 45 })
  @IsNumber()
  @Min(0.5)
  quantityValue!: number;

  @ApiProperty({ enum: ['PORTIONS', 'KG', 'LITERS', 'BOXES', 'TRAYS'], example: 'PORTIONS' })
  @IsEnum(['PORTIONS', 'KG', 'LITERS', 'BOXES', 'TRAYS'])
  quantityUnit!: 'PORTIONS' | 'KG' | 'LITERS' | 'BOXES' | 'TRAYS';

  @ApiPropertyOptional({ example: '2026-12-17T12:00:00.000Z' })
  @IsOptional()
  @IsISO8601()
  preparationTime?: string;

  @ApiPropertyOptional({ example: '2026-12-17T13:00:00.000Z' })
  @IsOptional()
  @IsISO8601()
  availableFrom?: string;

  @ApiPropertyOptional({ example: '2026-12-17T17:30:00.000Z' })
  @IsOptional()
  @IsISO8601()
  pickupWindowEnd?: string;

  @ApiProperty({ example: '2026-12-17T19:00:00.000Z' })
  @IsISO8601()
  @IsNotEmpty()
  expiresAt!: string;

  @ApiProperty({ example: 'Bhawani Singh Road, C-Scheme, Jaipur' })
  @IsString()
  @IsNotEmpty()
  pickupAddress!: string;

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

  @ApiPropertyOptional({ example: 4.2 })
  @IsOptional()
  @IsNumber()
  @Min(-40)
  @Max(120)
  temperatureCelsius?: number;

  @ApiPropertyOptional({ example: 'Maintain temperature below 4°C in insulated thermal boxes.' })
  @IsOptional()
  @IsString()
  storageInstructions?: string;

  @ApiPropertyOptional({ example: ['DAIRY'] })
  @IsOptional()
  @IsArray()
  allergens?: string[] = [];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsUrl({ require_tld: false }, { each: true })
  images?: string[];
}

export class UpdateFoodListingDto extends PartialType(CreateFoodListingDto) {
  @ApiPropertyOptional({
    enum: ['AVAILABLE', 'RESERVED', 'PICKUP_ASSIGNED', 'PICKED_UP', 'DELIVERED', 'EXPIRED', 'CANCELLED'],
  })
  @IsOptional()
  @IsEnum(['AVAILABLE', 'RESERVED', 'PICKUP_ASSIGNED', 'PICKED_UP', 'DELIVERED', 'EXPIRED', 'CANCELLED'])
  status?:
    | 'AVAILABLE'
    | 'RESERVED'
    | 'PICKUP_ASSIGNED'
    | 'PICKED_UP'
    | 'DELIVERED'
    | 'EXPIRED'
    | 'CANCELLED';
}
