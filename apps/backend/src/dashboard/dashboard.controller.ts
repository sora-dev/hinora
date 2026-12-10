import { Controller, Get } from '@nestjs/common';
import { AdminPortal } from '../auth/admin-portal.decorator';
import { CurrentUser, type AuthUser } from '../auth/auth-user';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @AdminPortal()
  @Get('admin')
  adminOverview() {
    return this.dashboard.adminOverview();
  }

  @Get('employee')
  employeeOverview(@CurrentUser() actor: AuthUser) {
    return this.dashboard.employeeOverview(actor.id);
  }
}
