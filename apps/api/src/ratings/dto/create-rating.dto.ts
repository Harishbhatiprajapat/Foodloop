import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class CreateRatingDto {
  @ApiProperty({ format: 'uuid', description: 'Completed reservation ID being reviewed' })
  @IsUUID()
  reservationId!: string;

  @ApiProperty({ minimum: 1, maximum: 5, example: 5, description: 'Overall rating from 1 to 5 stars' })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 5,
    example: 5,
    description: 'Food freshness rating (1-5)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  foodFreshnessRating?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 5,
    example: 5,
    description: 'Food quality & hygiene rating (1-5)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  foodQualityRating?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 5,
    example: 5,
    description: 'Pickup handoff experience rating (1-5)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  pickupExperienceRating?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 5,
    example: 5,
    description: 'Delivery experience rating (1-5)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  deliveryExperienceRating?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 5,
    example: 5,
    description: 'Pickup and delivery timeliness rating (1-5)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  timelinessRating?: number;

  @ApiPropertyOptional({
    maxLength: 500,
    example: 'Food arrived warm, securely sealed, and exactly on schedule.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}

export class UpdateRatingDto extends PartialType(
  OmitType(CreateRatingDto, ['reservationId'] as const),
) {}
