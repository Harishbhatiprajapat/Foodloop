import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateVolunteerProfileDto {
  @ApiProperty({ enum: ['WALKING', 'BICYCLE', 'E_BIKE', 'SCOOTER', 'CAR', 'VAN'], example: 'E_BIKE' })
  @IsEnum(['WALKING', 'BICYCLE', 'E_BIKE', 'SCOOTER', 'CAR', 'VAN'])
  vehicleType!: 'WALKING' | 'BICYCLE' | 'E_BIKE' | 'SCOOTER' | 'CAR' | 'VAN';

  @ApiProperty({ example: true })
  @IsBoolean()
  thermalTransportCapable!: boolean;

  @ApiPropertyOptional({ example: 'C-Scheme & MI Road Corridor, Jaipur' })
  @IsOptional()
  @IsString()
  serviceArea?: string;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  serviceRadiusKm?: number;

  @ApiPropertyOptional({ example: 'Civil Lines, Jaipur, Rajasthan 302006' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ example: 26.905 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 75.805 })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;
}

export class UpdateVolunteerProfileDto {
  @ApiPropertyOptional({ enum: ['WALKING', 'BICYCLE', 'E_BIKE', 'SCOOTER', 'CAR', 'VAN'] })
  @IsOptional()
  @IsEnum(['WALKING', 'BICYCLE', 'E_BIKE', 'SCOOTER', 'CAR', 'VAN'])
  vehicleType?: 'WALKING' | 'BICYCLE' | 'E_BIKE' | 'SCOOTER' | 'CAR' | 'VAN';

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  thermalTransportCapable?: boolean;

  @ApiPropertyOptional({ example: 'Central & South Jaipur' })
  @IsOptional()
  @IsString()
  serviceArea?: string;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  serviceRadiusKm?: number;

  @ApiPropertyOptional({ example: 'Malviya Nagar, Jaipur' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ example: 26.905 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 75.805 })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;
}

export class UpdateVolunteerStatusDto {
  @ApiProperty({ example: true, description: 'Courier availability for immediate rescue dispatch' })
  @IsBoolean()
  isAvailable!: boolean;

  @ApiPropertyOptional({ enum: ['WALKING', 'BICYCLE', 'E_BIKE', 'SCOOTER', 'CAR', 'VAN'] })
  @IsOptional()
  @IsEnum(['WALKING', 'BICYCLE', 'E_BIKE', 'SCOOTER', 'CAR', 'VAN'])
  vehicleType?: 'WALKING' | 'BICYCLE' | 'E_BIKE' | 'SCOOTER' | 'CAR' | 'VAN';

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  thermalTransportCapable?: boolean;

  @ApiPropertyOptional({ example: 26.905, description: 'Updated courier GPS latitude' })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 75.805, description: 'Updated courier GPS longitude' })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;
}
