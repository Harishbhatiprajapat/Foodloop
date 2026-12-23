import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreateReservationDto {
  @ApiProperty({ example: '00000000-0000-0000-0000-000000000001', description: 'UUID of food listing to reserve' })
  @IsUUID()
  listingId!: string;

  @ApiProperty({ example: 25, description: 'Partial or full quantity requested' })
  @IsNumber()
  @Min(0.5)
  requestedPortions!: number;

  @ApiPropertyOptional({ example: 'Requires insulated courier delivery by 19:30' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Optional NGO profile UUID (only usable by ADMIN)' })
  @IsOptional()
  @IsUUID()
  ngoId?: string;

  @ApiPropertyOptional({
    default: true,
    description: 'Automatically match and assign a nearby available volunteer courier using PostGIS',
  })
  @IsOptional()
  @IsBoolean()
  autoAssignVolunteer?: boolean;
}
