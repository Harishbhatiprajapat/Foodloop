import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, Public, Roles } from '../common';
import { ImpactService } from './impact.service';
import { ImpactQueryDto } from './dto/impact-query.dto';

@ApiTags('impact')
@Controller('impact')
export class ImpactController {
  constructor(private readonly impactService: ImpactService) {}

  @Public()
  @Get('metrics')
  @ApiOperation({ summary: 'Platform environmental, nutritional, and carbon ledger metrics' })
  @ApiResponse({ status: 200, description: 'Aggregate platform impact statistics' })
  getMetrics(@Query() query: ImpactQueryDto) {
    return this.impactService.getOverviewMetrics(query);
  }

  @Public()
  @Get('analytics')
  @ApiOperation({ summary: 'Real-time PostgreSQL Recharts analytics and methodology dataset' })
  @ApiResponse({ status: 200, description: 'Full impact charts dataset from database records' })
  getAnalytics(@Query() query: ImpactQueryDto) {
    return this.impactService.getAnalytics(query);
  }

  @Public()
  @Get('ledger')
  @ApiOperation({ summary: 'Auditable public log of recent verified food rescues' })
  @ApiResponse({ status: 200, description: 'Recent rescue ledger records' })
  getLedger() {
    return this.impactService.getRecentRescueLedger();
  }

  @ApiBearerAuth()
  @Roles('DONOR', 'ADMIN')
  @Get('role/donor')
  @ApiOperation({ summary: 'Donor-scoped impact metrics and charts' })
  getDonorMetrics(@CurrentUser() user: AuthenticatedUser) {
    return this.impactService.getDonorRoleMetrics(user);
  }

  @ApiBearerAuth()
  @Roles('NGO', 'ADMIN')
  @Get('role/ngo')
  @ApiOperation({ summary: 'NGO-scoped distribution metrics and charts' })
  getNgoMetrics(@CurrentUser() user: AuthenticatedUser) {
    return this.impactService.getNgoRoleMetrics(user);
  }

  @ApiBearerAuth()
  @Roles('VOLUNTEER', 'ADMIN')
  @Get('role/volunteer')
  @ApiOperation({ summary: 'Volunteer-scoped delivery & distance metrics' })
  getVolunteerMetrics(@CurrentUser() user: AuthenticatedUser) {
    return this.impactService.getVolunteerRoleMetrics(user);
  }

  @ApiBearerAuth()
  @Roles('ADMIN')
  @Get('role/admin')
  @ApiOperation({ summary: 'Admin platform-wide user growth and rescue trends' })
  getAdminMetrics() {
    return this.impactService.getAdminRoleMetrics();
  }
}
