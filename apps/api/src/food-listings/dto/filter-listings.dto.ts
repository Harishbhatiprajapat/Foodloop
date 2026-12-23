import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { FoodCategory } from '@foodloop/shared-types';

export class FilterFoodListingsDto {
  @ApiPropertyOptional({ enum: ['COOKED_MEALS', 'BAKERY', 'RAW_PRODUCE', 'PACKAGED_GOODS', 'DAIRY', 'BEVERAGES'] })
  @IsOptional()
  @IsEnum(['COOKED_MEALS', 'BAKERY', 'RAW_PRODUCE', 'PACKAGED_GOODS', 'DAIRY', 'BEVERAGES'])
  category?: FoodCategory;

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

  @ApiPropertyOptional({ example: 'VEGETARIAN' })
  @IsOptional()
  @IsString()
  dietaryTag?: string;

  @ApiPropertyOptional({ example: 'Jaipur' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 'Biryani', description: 'Search by title, description, or donor name' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: 10, description: 'Minimum remaining quantity required' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minQuantity?: number;

  @ApiPropertyOptional({ example: 3, description: 'Filter batches expiring within N hours' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(72)
  expiringSoonHours?: number;

  @ApiPropertyOptional({ example: true, description: 'Filter strictly active, unexpired listings with remaining quantity > 0' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  availableOnly?: boolean;

  @ApiPropertyOptional({ example: 26.911 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 75.801 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: 10, description: 'Search radius in kilometers' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(200)
  radiusKm?: number = 10;

  @ApiPropertyOptional({ enum: ['distance', 'expiry', 'quantity'] })
  @IsOptional()
  @IsEnum(['distance', 'expiry', 'quantity'])
  sortBy?: 'distance' | 'expiry' | 'quantity' = 'distance';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
