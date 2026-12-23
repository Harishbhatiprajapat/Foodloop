import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, GeoSearchQueryDto, Roles } from '../common';
import { DonorsService } from './donors.service';
import { CreateDonorProfileDto, UpdateDonorProfileDto } from './dto/create-donor-profile.dto';

@ApiTags('donors')
@ApiBearerAuth()
@Controller('donors')
export class DonorsController {
  constructor(private readonly donorsService: DonorsService) {}

  @Get()
  @ApiOperation({ summary: 'List registered food donors (supports PostGIS radius search)' })
  @ApiResponse({ status: 200, description: 'List of food donors' })
  findAll(@Query() query: GeoSearchQueryDto) {
    return this.donorsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get donor profile by Donor ID or User ID' })
  @ApiResponse({ status: 200, description: 'Donor profile' })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.donorsService.findOne(id, user);
  }

  @Roles('DONOR', 'ADMIN')
  @Post()
  @ApiOperation({ summary: 'Create donor organization profile for authenticated donor user' })
  @ApiResponse({ status: 201, description: 'Donor profile created' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateDonorProfileDto) {
    return this.donorsService.create(user.id, dto);
  }

  @Roles('DONOR', 'ADMIN')
  @Patch(':id')
  @ApiOperation({ summary: 'Update donor profile, FSSAI license, and verification documents' })
  @ApiResponse({ status: 200, description: 'Donor profile updated' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDonorProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.donorsService.update(id, dto, user);
  }
}
