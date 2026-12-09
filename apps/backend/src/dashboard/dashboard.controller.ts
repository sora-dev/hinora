import { BadRequestException, Controller, Get, Headers } from '@nestjs/common';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('admin')
  adminOverview() {
    return this.dashboard.adminOverview();
  }

  @Get('employee')
  employeeOverview(@Headers('x-hinora-user-id') userId?: string) {
    if (!userId?.trim()) {
      throw new BadRequestException('X-Hinora-User-Id is required.');
    }
    return this.dashboard.employeeOverview(userId.trim());
  }
}
