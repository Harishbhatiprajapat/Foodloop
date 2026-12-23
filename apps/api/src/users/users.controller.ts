import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, PaginationQueryDto, Roles } from '../common';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Roles('ADMIN')
  @Get()
  @ApiOperation({ summary: 'List all platform users (ADMIN only)' })
  @ApiResponse({ status: 200, description: 'Paginated user directory' })
  findAll(@Query() query: PaginationQueryDto) {
    const limit = query.limit ?? 20;
    const offset = ((query.page ?? 1) - 1) * limit;
    return this.usersService.findAll(limit, offset);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get user details by ID (owner or ADMIN)' })
  @ApiResponse({ status: 200, description: 'User record' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.usersService.findOne(id, user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update user profile (owner or ADMIN)' })
  @ApiResponse({ status: 200, description: 'User profile updated' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.update(id, updateUserDto, user);
  }
}
