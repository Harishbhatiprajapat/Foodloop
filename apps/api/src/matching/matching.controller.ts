import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public, Roles } from '../common';
import { MatchingService } from './matching.service';
import { RoutesService } from './routes.service';
import { ComputeRouteDto, MatchingRadiusQueryDto, MatchRequestDto } from './dto/match-request.dto';

@ApiTags('matching')
@ApiBearerAuth()
@Controller('matching')
export class MatchingController {
  constructor(
    private readonly matchingService: MatchingService,
    private readonly routesService: RoutesService,
  ) {}

  @Public()
  @Post('routes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Compute pickup and delivery routes (road distance, ETA & polyline) via Google Maps Routes API',
  })
  @ApiResponse({ status: 200, description: 'Computed pickup & delivery route telemetry' })
  computeRoutes(@Body() dto: ComputeRouteDto) {
    return this.routesService.computeRoutes(dto);
  }

  @Roles('NGO', 'DONOR', 'ADMIN')
  @Get('recommendations')
  @ApiOperation({
    summary: 'Geospatial donor-to-NGO matching scored by distance, expiry, dietary fit & capacity',
  })
  @ApiResponse({ status: 200, description: 'Matched donor-NGO pairs with compatibility scores' })
  getMatches(@Query() dto: MatchRequestDto) {
    return this.matchingService.findOptimalMatches(dto);
  }

  @Roles('DONOR', 'ADMIN')
  @Get('listing/:listingId/ngos')
  @ApiOperation({ summary: 'Find and score verified NGOs near a specific food listing' })
  @ApiResponse({ status: 200, description: 'Ranked matching NGOs' })
  matchNgosForListing(
    @Param('listingId', ParseUUIDPipe) listingId: string,
    @Query() query: MatchingRadiusQueryDto,
  ) {
    return this.matchingService.matchNgosForListing(listingId, query.radiusKm ?? 15);
  }

  @Roles('NGO', 'DONOR', 'VOLUNTEER', 'ADMIN')
  @Get('reservation/:reservationId/volunteers')
  @ApiOperation({
    summary: 'Find available volunteers near donor pickup matching thermal & availability criteria',
  })
  @ApiResponse({ status: 200, description: 'Ranked nearby volunteers' })
  matchVolunteersForReservation(
    @Param('reservationId', ParseUUIDPipe) reservationId: string,
    @Query() query: MatchingRadiusQueryDto,
  ) {
    return this.matchingService.matchVolunteersForReservation(reservationId, query.radiusKm ?? 10);
  }
}
