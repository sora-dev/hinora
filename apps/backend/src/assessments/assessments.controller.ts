import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser, type AuthUser } from '../auth/auth-user';
import { Roles } from '../auth/roles.decorator';
import { AssessmentsService } from './assessments.service';

@Controller('assessments')
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Roles(Role.ADMIN)
  @Get()
  listAssessments() {
    return this.assessmentsService.listAssessments();
  }

  @Get('policy/:policyId/take')
  getTakeForPolicy(
    @Param('policyId') policyId: string,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.assessmentsService.getTakeForPolicy(policyId, actor.id);
  }

  @Post('policy/:policyId/submit')
  submitTakeForPolicy(
    @Param('policyId') policyId: string,
    @CurrentUser() actor: AuthUser,
    @Body() body?: Record<string, unknown>,
  ) {
    return this.assessmentsService.submitTakeForPolicy(
      policyId,
      actor.id,
      body ?? {},
    );
  }

  @Put('policy/:policyId/draft')
  saveDraftForPolicy(
    @Param('policyId') policyId: string,
    @CurrentUser() actor: AuthUser,
    @Body() body?: Record<string, unknown>,
  ) {
    return this.assessmentsService.saveDraftForPolicy(
      policyId,
      actor.id,
      body ?? {},
    );
  }

  @Delete('policy/:policyId/draft')
  clearDraftForPolicy(
    @Param('policyId') policyId: string,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.assessmentsService.clearDraftForPolicy(policyId, actor.id);
  }

  @Roles(Role.ADMIN)
  @Get('policy/:policyId')
  getAssessmentForPolicy(@Param('policyId') policyId: string) {
    return this.assessmentsService.getAssessmentForPolicy(policyId);
  }

  @Roles(Role.ADMIN)
  @Put('policy/:policyId')
  saveAssessmentForPolicy(
    @Param('policyId') policyId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.assessmentsService.saveAssessmentForPolicy(policyId, body);
  }

  @Roles(Role.ADMIN)
  @Delete('policy/:policyId')
  deleteAssessmentForPolicy(@Param('policyId') policyId: string) {
    return this.assessmentsService.deleteAssessmentForPolicy(policyId);
  }
}
