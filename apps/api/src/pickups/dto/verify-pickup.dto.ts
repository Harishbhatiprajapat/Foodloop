import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';

export class CreatePickupDto {
  @ApiProperty({ description: 'UUID of confirmed reservation' })
  @IsUUID()
  reservationId!: string;

  @ApiPropertyOptional({ description: 'Optional Volunteer UUID to pre-assign' })
  @IsOptional()
  @IsUUID()
  volunteerId?: string;
}

export class AssignVolunteerDto {
  @ApiPropertyOptional({
    description: 'Volunteer UUID (if omitted by an authenticated VOLUNTEER, assigns self)',
  })
  @IsOptional()
  @IsUUID()
  volunteerId?: string;
}

export class VerifyPickupDto {
  @ApiProperty({ example: '482910', description: '6-digit OTP code' })
  @IsString()
  @IsNotEmpty()
  @Length(6, 6)
  otp!: string;

  @ApiProperty({ example: 4.2, description: 'Measured core food temperature in Celsius' })
  @IsNumber()
  @Min(-40)
  @Max(120)
  temperatureCelsius!: number;

  @ApiPropertyOptional({ example: 26.8979 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 75.808 })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: 'Sealed in thermal crate at 4.2°C' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdatePickupStatusDto {
  @ApiProperty({
    enum: ['SCHEDULED', 'EN_ROUTE', 'IN_INSPECTION', 'COMPLETED', 'REJECTED_TEMPERATURE'],
  })
  @IsEnum(['SCHEDULED', 'EN_ROUTE', 'IN_INSPECTION', 'COMPLETED', 'REJECTED_TEMPERATURE'])
  status!: 'SCHEDULED' | 'EN_ROUTE' | 'IN_INSPECTION' | 'COMPLETED' | 'REJECTED_TEMPERATURE';

  @ApiPropertyOptional({ example: 26.905 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 75.804 })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: 'Temperature exceeded safe cold-chain threshold (11.5°C)' })
  @IsOptional()
  @IsString()
  rejectionReason?: string;
}

export class RecordPickupEventDto {
  @ApiProperty({ example: 'TEMPERATURE_LOG', description: 'Event type label' })
  @IsString()
  @IsNotEmpty()
  eventType!: string;

  @ApiPropertyOptional({ example: 26.905 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 75.804 })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: 4.5 })
  @IsOptional()
  @IsNumber()
  @Min(-40)
  @Max(120)
  temperatureCelsius?: number;

  @ApiPropertyOptional({ example: 'Courier approaching shelter drop-off' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class RecordTemperatureDto {
  @ApiProperty({ example: 4.1, description: 'Measured food temperature in Celsius (-40 to 120)' })
  @IsNumber()
  @Min(-40)
  @Max(120)
  temperatureCelsius!: number;

  @ApiPropertyOptional({ example: 'DELIVERY', enum: ['PICKUP', 'TRANSIT', 'DELIVERY'] })
  @IsOptional()
  @IsEnum(['PICKUP', 'TRANSIT', 'DELIVERY'])
  stage?: 'PICKUP' | 'TRANSIT' | 'DELIVERY' = 'DELIVERY';

  @ApiPropertyOptional({ example: 26.905 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 75.804 })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: 'Core food temperature checked at NGO intake dock' })
  @IsOptional()
  @IsString()
  notes?: string;
}
