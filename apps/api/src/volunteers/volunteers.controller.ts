import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, Roles, VolunteerSearchQueryDto } from '../common';
import { VolunteersService } from './volunteers.service';
import {
  CreateVolunteerProfileDto,
  UpdateVolunteerProfileDto,
  UpdateVolunteerStatusDto,
} from './dto/update-volunteer-status.dto';

@ApiTags('volunteers')
@ApiBearerAuth()
@Controller('volunteers')
export class VolunteersController {
  constructor(private readonly volunteersService: VolunteersService) {}

  @Get()
  @ApiOperation({ summary: 'List registered volunteers (supports PostGIS radius search)' })
  @ApiResponse({ status: 200, description: 'List of volunteers' })
  findAll(@Query() query: VolunteerSearchQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.volunteersService.findAll(query, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get volunteer profile by Volunteer ID or User ID' })
  @ApiResponse({ status: 200, description: 'Volunteer record' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.volunteersService.findOne(id, user);
  }

  @Roles('VOLUNTEER', 'ADMIN')
  @Post()
  @ApiOperation({ summary: 'Create volunteer courier profile for authenticated user' })
  @ApiResponse({ status: 201, description: 'Volunteer profile created' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateVolunteerProfileDto) {
    return this.volunteersService.create(user.id, dto);
  }

  @Roles('VOLUNTEER', 'ADMIN')
  @Patch(':id')
  @ApiOperation({ summary: 'Update volunteer vehicle, thermal capability, availability, address & service area' })
  @ApiResponse({ status: 200, description: 'Volunteer profile updated' })
  updateProfile(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVolunteerProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.volunteersService.updateProfile(id, dto, user);
  }

  @Roles('VOLUNTEER', 'ADMIN')
  @Patch(':id/status')
  @ApiOperation({ summary: 'Update volunteer active availability and live GPS location' })
  @ApiResponse({ status: 200, description: 'Status updated' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVolunteerStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.volunteersService.updateStatus(id, dto, user);
  }
}
