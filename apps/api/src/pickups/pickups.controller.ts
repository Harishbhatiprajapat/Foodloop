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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, Roles } from '../common';
import { PickupsService } from './pickups.service';
import {
  AssignVolunteerDto,
  CreatePickupDto,
  RecordPickupEventDto,
  RecordTemperatureDto,
  UpdatePickupStatusDto,
  VerifyPickupDto,
} from './dto/verify-pickup.dto';

@ApiTags('pickups')
@ApiBearerAuth()
@Controller('pickups')
export class PickupsController {
  constructor(private readonly pickupsService: PickupsService) {}

  @Get()
  @ApiOperation({ summary: 'List pickup and delivery dispatch records scoped to role' })
  @ApiResponse({ status: 200, description: 'Pickup records' })
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.pickupsService.findAll(user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get pickup record and telemetry events by ID' })
  @ApiResponse({ status: 200, description: 'Pickup details' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.pickupsService.findOne(id, user);
  }

  @Roles('NGO', 'DONOR', 'VOLUNTEER', 'ADMIN')
  @Post()
  @ApiOperation({ summary: 'Schedule pickup for a confirmed reservation and generate hashed OTPs' })
  @ApiResponse({ status: 201, description: 'Pickup scheduled' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePickupDto) {
    return this.pickupsService.create(user, dto);
  }

  @Roles('VOLUNTEER', 'NGO', 'ADMIN')
  @Patch(':id/assign-volunteer')
  @ApiOperation({ summary: 'Assign volunteer courier to pickup task' })
  @ApiResponse({ status: 200, description: 'Volunteer assigned and dispatched' })
  assignVolunteer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignVolunteerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.pickupsService.assignVolunteer(id, dto, user);
  }

  @Roles('VOLUNTEER', 'DONOR', 'ADMIN')
  @Post(':id/verify-pickup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify donor handoff OTP and departure food temperature' })
  @ApiResponse({ status: 200, description: 'Pickup OTP verified and batch in transit' })
  verifyPickup(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyPickupDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.pickupsService.verifyPickup(id, dto, user);
  }

  @Roles('VOLUNTEER', 'DONOR', 'ADMIN')
  @Post(':id/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Alias for verify-pickup: verify pickup OTP and temperature' })
  @ApiResponse({ status: 200, description: 'Pickup verified and dispatched' })
  verifyAlias(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyPickupDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.pickupsService.verifyPickup(id, dto, user);
  }

  @Roles('VOLUNTEER', 'NGO', 'ADMIN')
  @Post(':id/verify-delivery')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify NGO delivery OTP, intake temperature, and record impact' })
  @ApiResponse({ status: 200, description: 'Delivery completed and impact recorded' })
  verifyDelivery(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyPickupDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.pickupsService.verifyDelivery(id, dto, user);
  }

  @Roles('VOLUNTEER', 'ADMIN')
  @Patch(':id/status')
  @ApiOperation({ summary: 'Update pickup status and live courier location' })
  @ApiResponse({ status: 200, description: 'Pickup status updated' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePickupStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.pickupsService.updateStatus(id, dto, user);
  }

  @Roles('VOLUNTEER', 'ADMIN')
  @Post(':id/events')
  @ApiOperation({ summary: 'Record pickup telemetry event (GPS coordinates / temperature)' })
  @ApiResponse({ status: 201, description: 'Pickup telemetry event logged' })
  recordEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordPickupEventDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.pickupsService.recordEvent(id, dto, user);
  }

  @Roles('VOLUNTEER', 'NGO', 'DONOR', 'ADMIN')
  @Post(':id/temperature')
  @ApiOperation({ summary: 'Record delivery or transit food temperature with thermal safety validation' })
  @ApiResponse({ status: 201, description: 'Temperature reading recorded' })
  recordTemperature(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordTemperatureDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.pickupsService.recordTemperature(id, dto, user);
  }
}
