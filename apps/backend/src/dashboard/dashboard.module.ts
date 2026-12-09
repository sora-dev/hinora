import { Module } from '@nestjs/common';
import { PolicyAssignmentsModule } from '../policy-assignments/policy-assignments.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [PolicyAssignmentsModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
