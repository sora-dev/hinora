import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser, type AuthUser } from '../auth/auth-user';
import { Roles } from '../auth/roles.decorator';
import { ComplianceNotificationsService } from './compliance-notifications.service';
import { ComplianceService } from './compliance.service';

@Controller('compliance')
export class ComplianceController {
  constructor(
    private readonly complianceService: ComplianceService,
    private readonly notifications: ComplianceNotificationsService,
  ) {}

  @Get('me')
  getMine(@CurrentUser() actor: AuthUser) {
    return this.complianceService.getMine(actor.id);
  }

  @Post('me/acknowledge')
  acknowledgeMine(
    @Body() body: Record<string, unknown>,
    @CurrentUser() actor: AuthUser,
  ) {
    const policyId = typeof body.policyId === 'string' ? body.policyId : '';
    return this.complianceService.acknowledgeMine(actor.id, policyId);
  }

  @Roles(Role.ADMIN)
  @Get('summaries')
  listSummaries() {
    return this.complianceService.listSummaries();
  }

  @Roles(Role.ADMIN)
  @Get('policies/:policyId/overview')
  getOverview(@Param('policyId') policyId: string) {
    return this.complianceService.getOverview(policyId);
  }

  @Roles(Role.ADMIN)
  @Get('policies/:policyId/activity')
  getActivity(@Param('policyId') policyId: string) {
    return this.complianceService.getActivity(policyId);
  }

  @Roles(Role.ADMIN)
  @Get('policies/:policyId/employees')
  getEmployees(@Param('policyId') policyId: string) {
    return this.complianceService.getEmployees(policyId);
  }

  @Roles(Role.ADMIN)
  @Get('policies/:policyId/certificates')
  getCertificates(@Param('policyId') policyId: string) {
    return this.complianceService.getCertificates(policyId);
  }

  @Roles(Role.ADMIN)
  @Post('policies/:policyId/certificates/generate-missing')
  generateMissingCertificates(@Param('policyId') policyId: string) {
    return this.complianceService.generateMissingCertificates(policyId);
  }

  @Roles(Role.ADMIN)
  @Post('policies/:policyId/certificates/notify')
  notifyCertificates(
    @Param('policyId') policyId: string,
    @Body() body: Record<string, unknown>,
  ) {
    const userIds = Array.isArray(body.userIds)
      ? body.userIds.filter((value): value is string => typeof value === 'string')
      : undefined;
    return this.complianceService.notifyCertificates(policyId, userIds);
  }

  @Roles(Role.ADMIN)
  @Post('policies/:policyId/certificates/:userId/issue')
  issueCertificate(
    @Param('policyId') policyId: string,
    @Param('userId') userId: string,
  ) {
    return this.complianceService.issueCertificate(policyId, userId);
  }

  @Roles(Role.ADMIN)
  @Get('policies/:policyId/assessment')
  getAssessment(@Param('policyId') policyId: string) {
    return this.complianceService.getAssessment(policyId);
  }

  @Roles(Role.ADMIN)
  @Get('policies/:policyId/notifications')
  getNotifications(@Param('policyId') policyId: string) {
    return this.notifications.getForPolicy(policyId);
  }

  @Roles(Role.ADMIN)
  @Post('policies/:policyId/notifications/send')
  sendNotification(
    @Param('policyId') policyId: string,
    @Body() body: Record<string, unknown>,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.notifications.sendNow(policyId, body ?? {}, actor.id);
  }

  @Roles(Role.ADMIN)
  @Post('policies/:policyId/notifications/rules')
  createNotificationRule(
    @Param('policyId') policyId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.notifications.createRule(policyId, body ?? {});
  }

  @Roles(Role.ADMIN)
  @Patch('policies/:policyId/notifications/rules/:ruleId')
  updateNotificationRule(
    @Param('policyId') policyId: string,
    @Param('ruleId') ruleId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.notifications.updateRule(policyId, ruleId, body ?? {});
  }

  @Roles(Role.ADMIN)
  @Delete('policies/:policyId/notifications/rules/:ruleId')
  deleteNotificationRule(
    @Param('policyId') policyId: string,
    @Param('ruleId') ruleId: string,
  ) {
    return this.notifications.deleteRule(policyId, ruleId);
  }
}
