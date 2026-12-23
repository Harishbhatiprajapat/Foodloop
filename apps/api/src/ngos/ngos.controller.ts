import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, GeoSearchQueryDto, Roles } from '../common';
import { NgosService } from './ngos.service';
import { CreateNgoProfileDto, UpdateNgoProfileDto } from './dto/create-ngo-profile.dto';

@ApiTags('ngos')
@ApiBearerAuth()
@Controller('ngos')
export class NgosController {
  constructor(private readonly ngosService: NgosService) {}

  @Get()
  @ApiOperation({ summary: 'List partner NGOs (supports PostGIS radius search)' })
  @ApiResponse({ status: 200, description: 'List of NGOs' })
  findAll(@Query() query: GeoSearchQueryDto) {
    return this.ngosService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get NGO details by NGO ID or User ID' })
  @ApiResponse({ status: 200, description: 'NGO profile' })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ngosService.findOne(id, user);
  }

  @Roles('NGO', 'ADMIN')
  @Post()
  @ApiOperation({ summary: 'Create NGO profile for authenticated NGO user' })
  @ApiResponse({ status: 201, description: 'NGO profile registered' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateNgoProfileDto) {
    return this.ngosService.create(user.id, dto);
  }

  @Roles('NGO', 'ADMIN')
  @Patch(':id')
  @ApiOperation({ summary: 'Update NGO registration details, service radius, requirements & verification docs' })
  @ApiResponse({ status: 200, description: 'NGO profile updated' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateNgoProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ngosService.update(id, dto, user);
  }
}
