import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { NotificationType } from '@foodloop/shared-types';

export class CreateNotificationDto {
  @ApiProperty({ example: 'usr-1' })
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @ApiProperty({ example: 'New Surplus Batch Nearby' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({ example: 'The Oberoi Kitchens has published 45 portions of Cooked Meals' })
  @IsString()
  @IsNotEmpty()
  message!: string;

  @ApiProperty({
    enum: [
      'LISTING_AVAILABLE',
      'RESERVATION_CONFIRMED',
      'PICKUP_DISPATCHED',
      'DELIVERY_COMPLETED',
      'VERIFICATION_UPDATE',
      'URGENT_EXPIRY_ALERT',
    ],
  })
  @IsEnum([
    'LISTING_AVAILABLE',
    'RESERVATION_CONFIRMED',
    'PICKUP_DISPATCHED',
    'DELIVERY_COMPLETED',
    'VERIFICATION_UPDATE',
    'URGENT_EXPIRY_ALERT',
  ])
  type!: NotificationType;

  @ApiPropertyOptional({ example: '/ngo/discover' })
  @IsOptional()
  @IsString()
  actionUrl?: string;
}

