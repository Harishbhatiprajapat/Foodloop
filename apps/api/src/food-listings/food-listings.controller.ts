import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, Public, Roles } from '../common';
import { FoodListingsService } from './food-listings.service';
import { CreateFoodListingDto, UpdateFoodListingDto } from './dto/create-listing.dto';
import { FilterFoodListingsDto } from './dto/filter-listings.dto';

@ApiTags('food-listings')
@ApiBearerAuth()
@Controller('food-listings')
export class FoodListingsController {
  constructor(private readonly foodListingsService: FoodListingsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Discover surplus food listings (supports PostGIS radius and dietary filters)' })
  @ApiResponse({ status: 200, description: 'List of food listings' })
  findAll(@Query() filters: FilterFoodListingsDto) {
    return this.foodListingsService.findAll(filters);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get single food listing batch by ID' })
  @ApiResponse({ status: 200, description: 'Food listing details' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.foodListingsService.findOne(id);
  }

  @Roles('DONOR', 'ADMIN')
  @Post()
  @ApiOperation({ summary: 'Publish new surplus food batch from verified commercial donor' })
  @ApiResponse({ status: 201, description: 'Food listing published successfully' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateFoodListingDto) {
    return this.foodListingsService.create(user, dto);
  }

  @Roles('DONOR', 'ADMIN')
  @Patch(':id')
  @ApiOperation({ summary: 'Update surplus food batch (owning DONOR or ADMIN)' })
  @ApiResponse({ status: 200, description: 'Food listing updated successfully' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFoodListingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.foodListingsService.update(id, dto, user);
  }

  @Roles('DONOR', 'ADMIN')
  @Delete(':id')
  @ApiOperation({ summary: 'Delete or cancel surplus food batch (owning DONOR or ADMIN)' })
  @ApiResponse({ status: 200, description: 'Food listing deleted or cancelled' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.foodListingsService.remove(id, user);
  }
}
