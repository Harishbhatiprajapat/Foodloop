import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, PaginationQueryDto, Roles } from '../common';
import { AdminService } from './admin.service';
import {
  AdminListingsQueryDto,
  AdminUpdateListingStatusDto,
  AdminUsersQueryDto,
  AdminVerificationsQueryDto,
  SuspendUserDto,
  VerifyOrganizationDto,
} from './dto/verify-organization.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('users')
  @ApiOperation({ summary: 'List all platform users with optional role filter (ADMIN)' })
  @ApiResponse({ status: 200, description: 'Users list' })
  listUsers(@Query() query: AdminUsersQueryDto) {
    const limit = query?.limit ?? 50;
    const offset = ((query?.page ?? 1) - 1) * limit;
    return this.adminService.listUsers(query?.role, limit, offset);
  }

  @Patch('users/:id/suspend')
  @ApiOperation({ summary: 'Suspend or reactivate user account and revoke active tokens (ADMIN)' })
  @ApiResponse({ status: 200, description: 'User status updated' })
  suspendUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspendUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.setUserActiveStatus(id, dto, actor);
  }

  @Get('verifications')
  @ApiOperation({ summary: 'List donor & NGO verification applications (ADMIN)' })
  @ApiResponse({ status: 200, description: 'Verification queue' })
  getQueue(@Query() query?: AdminVerificationsQueryDto) {
    return this.adminService.getVerificationQueue(query?.status);
  }

  @Post('verifications/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve or reject donor/NGO verification by profile ID (ADMIN)' })
  @ApiResponse({ status: 200, description: 'Verification decision recorded' })
  verify(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyOrganizationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.processVerification(id, dto, actor);
  }

  @Patch('donors/:id/verify')
  @ApiOperation({ summary: 'Approve or reject a donor organization (ADMIN)' })
  @ApiResponse({ status: 200, description: 'Donor verification updated' })
  verifyDonor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyOrganizationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.verifyDonor(id, dto, actor);
  }

  @Patch('ngos/:id/verify')
  @ApiOperation({ summary: 'Approve or reject an NGO organization (ADMIN)' })
  @ApiResponse({ status: 200, description: 'NGO verification updated' })
  verifyNgo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyOrganizationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.verifyNgo(id, dto, actor);
  }

  @Get('listings')
  @ApiOperation({ summary: 'Audit all surplus food listings across platform (ADMIN)' })
  @ApiResponse({ status: 200, description: 'Listings audit view' })
  listListings(@Query() query?: AdminListingsQueryDto) {
    const limit = query?.limit ?? 50;
    const offset = ((query?.page ?? 1) - 1) * limit;
    return this.adminService.listListings(limit, offset, query?.status);
  }

  @Patch('listings/:id/status')
  @ApiOperation({ summary: 'Admin override listing status (e.g., safety cancellation)' })
  @ApiResponse({ status: 200, description: 'Listing status updated' })
  updateListingStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateListingStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.updateListingStatus(id, dto, actor);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Retrieve immutable platform audit logs (ADMIN)' })
  @ApiResponse({ status: 200, description: 'Audit logs list' })
  getAuditLogs(@Query() pagination?: PaginationQueryDto) {
    const limit = pagination?.limit ?? 50;
    const offset = ((pagination?.page ?? 1) - 1) * limit;
    return this.adminService.getAuditLogs(limit, offset);
  }

  @Get('telemetry')
  @ApiOperation({ summary: 'Get live platform health and safety telemetry from DB (ADMIN)' })
  @ApiResponse({ status: 200, description: 'System telemetry metrics' })
  getTelemetry() {
    return this.adminService.getSystemHealthTelemetry();
  }
}
