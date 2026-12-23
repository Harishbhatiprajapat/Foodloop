import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiResponse, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { AuthenticatedUser, CurrentUser, Roles } from '../common';
import { ReservationsService } from './reservations.service';
import { CreateReservationDto } from './dto/create-reservation.dto';

export class CancelReservationDto {
  @ApiPropertyOptional({ example: 'Shelter capacity adjusted' })
  @IsOptional()
  @IsString()
  reason?: string;
}

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Get()
  @ApiOperation({ summary: 'List reservations scoped to authenticated role' })
  @ApiResponse({ status: 200, description: 'List of reservations' })
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.reservationsService.findAll(user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get reservation details by ID' })
  @ApiResponse({ status: 200, description: 'Reservation details' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.reservationsService.findOne(id, user);
  }

  @Roles('NGO', 'ADMIN')
  @Post()
  @ApiOperation({
    summary: 'Claim full or partial surplus quantity using row-level PostgreSQL locking',
  })
  @ApiResponse({ status: 201, description: 'Reservation confirmed atomically' })
  @ApiResponse({ status: 409, description: 'Insufficient remaining quantity or expired listing' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateReservationDto) {
    return this.reservationsService.create(user, dto);
  }

  @Roles('NGO', 'DONOR', 'ADMIN')
  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel reservation and atomically restore remaining food quantity' })
  @ApiResponse({ status: 200, description: 'Reservation cancelled' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelReservationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reservationsService.cancel(id, user, dto?.reason);
  }
}
