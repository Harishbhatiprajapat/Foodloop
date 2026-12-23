import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, Public, Roles } from '../common';
import { CreateRatingDto, UpdateRatingDto } from './dto/create-rating.dto';
import { RatingsService } from './ratings.service';

@ApiTags('ratings')
@ApiBearerAuth()
@Controller('ratings')
export class RatingsController {
  constructor(private readonly ratingsService: RatingsService) {}

  @Roles('NGO', 'DONOR', 'VOLUNTEER', 'ADMIN')
  @Post()
  @ApiOperation({ summary: 'Submit a post-delivery rating and review for a completed reservation' })
  @ApiResponse({ status: 201, description: 'Rating created and average ratings updated' })
  @ApiResponse({ status: 400, description: 'Delivery is not yet completed' })
  @ApiResponse({ status: 403, description: 'Not a participant of the reservation' })
  @ApiResponse({ status: 409, description: 'Duplicate review by the same reviewer' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateRatingDto) {
    return this.ratingsService.create(user, dto);
  }

  @Roles('NGO', 'DONOR', 'VOLUNTEER', 'ADMIN')
  @Patch(':id')
  @ApiOperation({ summary: 'Update your own submitted post-delivery rating and recalculate averages' })
  @ApiResponse({ status: 200, description: 'Review updated and averages recalculated' })
  @ApiResponse({ status: 403, description: 'Not permitted to edit another user review' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateRatingDto,
  ) {
    return this.ratingsService.update(id, user, dto);
  }

  @Roles('NGO', 'DONOR', 'VOLUNTEER', 'ADMIN')
  @Get('my')
  @ApiOperation({ summary: 'List ratings submitted by the currently authenticated user' })
  @ApiResponse({ status: 200, description: 'Submitted reviews for the authenticated user' })
  findMyReviews(@CurrentUser() user: AuthenticatedUser) {
    return this.ratingsService.findMyReviews(user);
  }

  @Public()
  @Get('listing/:listingId')
  @ApiOperation({ summary: 'Get verified post-delivery reviews for a specific food listing' })
  @ApiResponse({ status: 200, description: 'Food listing reviews and summary' })
  findByListing(@Param('listingId', ParseUUIDPipe) listingId: string) {
    return this.ratingsService.findByListing(listingId);
  }

  @Public()
  @Get('donor/:donorId')
  @ApiOperation({ summary: 'Get verified post-delivery ratings summary and reviews for a donor' })
  @ApiResponse({ status: 200, description: 'Donor ratings summary and review list' })
  findByDonor(@Param('donorId', ParseUUIDPipe) donorId: string) {
    return this.ratingsService.findByDonor(donorId);
  }

  @Public()
  @Get('ngo/:ngoId')
  @ApiOperation({ summary: 'Get verified post-delivery ratings summary and reviews for an NGO' })
  @ApiResponse({ status: 200, description: 'NGO ratings summary and review list' })
  findByNgo(@Param('ngoId', ParseUUIDPipe) ngoId: string) {
    return this.ratingsService.findByNgo(ngoId);
  }

  @Public()
  @Get('volunteer/:volunteerId')
  @ApiOperation({
    summary: 'Get verified post-delivery ratings summary and reviews for a volunteer',
  })
  @ApiResponse({ status: 200, description: 'Volunteer ratings summary and review list' })
  findByVolunteer(@Param('volunteerId', ParseUUIDPipe) volunteerId: string) {
    return this.ratingsService.findByVolunteer(volunteerId);
  }
}
