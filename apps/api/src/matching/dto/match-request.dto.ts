import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class RouteWaypointDto {
  @ApiProperty({ example: 26.8979 })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({ example: 75.808 })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;
}

export class ComputeRouteDto {
  @ApiPropertyOptional({ type: RouteWaypointDto, description: 'Origin coordinate (e.g. courier or NGO)' })
  @IsOptional()
  @ValidateNested()
  @Type(() => RouteWaypointDto)
  origin?: RouteWaypointDto;

  @ApiPropertyOptional({ type: RouteWaypointDto, description: 'Destination coordinate (e.g. donor or NGO)' })
  @IsOptional()
  @ValidateNested()
  @Type(() => RouteWaypointDto)
  destination?: RouteWaypointDto;

  @ApiPropertyOptional({ type: RouteWaypointDto, description: 'Donor pickup coordinate when computing split pickup + delivery routes' })
  @IsOptional()
  @ValidateNested()
  @Type(() => RouteWaypointDto)
  pickupPoint?: RouteWaypointDto;

  @ApiPropertyOptional({ type: RouteWaypointDto, description: 'NGO delivery coordinate when computing split pickup + delivery routes' })
  @IsOptional()
  @ValidateNested()
  @Type(() => RouteWaypointDto)
  deliveryPoint?: RouteWaypointDto;

  @ApiPropertyOptional({ enum: ['DRIVE', 'TWO_WHEELER', 'BICYCLE', 'WALK'], default: 'TWO_WHEELER' })
  @IsOptional()
  @IsEnum(['DRIVE', 'TWO_WHEELER', 'BICYCLE', 'WALK'])
  travelMode?: 'DRIVE' | 'TWO_WHEELER' | 'BICYCLE' | 'WALK' = 'TWO_WHEELER';

  @ApiPropertyOptional({ description: 'Optional pickup record UUID to store computed route summary' })
  @IsOptional()
  @IsUUID()
  pickupId?: string;
}

export class MatchRequestDto {
  @ApiPropertyOptional({ example: 26.8979, description: 'Latitude for proximity search' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 75.808, description: 'Longitude for proximity search' })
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
  @Min(1)
  @Max(200)
  radiusKm?: number = 10;
}

export class MatchingRadiusQueryDto {
  @ApiPropertyOptional({ example: 15, description: 'Search radius in kilometers' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(200)
  radiusKm?: number;
}

