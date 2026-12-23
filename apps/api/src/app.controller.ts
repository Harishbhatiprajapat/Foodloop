import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Public } from './common';
import { AppService } from './app.service';

@ApiTags('system')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'Platform health status and module telemetry' })
  @ApiResponse({ status: 200, description: 'Backend service is healthy' })
  async getHealth() {
    return this.appService.getHealthStatus();
  }
}
