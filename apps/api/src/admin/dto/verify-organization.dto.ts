import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class AdminUsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['DONOR', 'NGO', 'VOLUNTEER', 'ADMIN'] })
  @IsOptional()
  @IsEnum(['DONOR', 'NGO', 'VOLUNTEER', 'ADMIN'])
  role?: 'DONOR' | 'NGO' | 'VOLUNTEER' | 'ADMIN';
}

export class AdminVerificationsQueryDto {
  @ApiPropertyOptional({ enum: ['PENDING', 'VERIFIED', 'REJECTED', 'ALL'] })
  @IsOptional()
  @IsEnum(['PENDING', 'VERIFIED', 'REJECTED', 'ALL'])
  status?: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'ALL';
}

export class AdminListingsQueryDto extends PaginationQueryDto {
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

export class VerifyOrganizationDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  approved!: boolean;

  @ApiProperty({ example: 'FSSAI License verified against national registry' })
  @IsString()
  @IsNotEmpty()
  auditNotes!: string;
}

export class SuspendUserDto {
  @ApiProperty({ example: false, description: 'Set false to suspend user, true to reactivate' })
  @IsBoolean()
  isActive!: boolean;

  @ApiPropertyOptional({ example: 'Repeated temperature compliance violations' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class AdminUpdateListingStatusDto {
  @ApiProperty({
    enum: ['AVAILABLE', 'RESERVED', 'PICKUP_ASSIGNED', 'PICKED_UP', 'DELIVERED', 'EXPIRED', 'CANCELLED'],
  })
  @IsEnum(['AVAILABLE', 'RESERVED', 'PICKUP_ASSIGNED', 'PICKED_UP', 'DELIVERED', 'EXPIRED', 'CANCELLED'])
  status!:
    | 'AVAILABLE'
    | 'RESERVED'
    | 'PICKUP_ASSIGNED'
    | 'PICKED_UP'
    | 'DELIVERED'
    | 'EXPIRED'
    | 'CANCELLED';

  @ApiPropertyOptional({ example: 'Removed by food safety compliance audit' })
  @IsOptional()
  @IsString()
  reason?: string;
}
