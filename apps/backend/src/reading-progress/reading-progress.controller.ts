import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/auth-user';
import { ReadingProgressService } from './reading-progress.service';

@Controller('reading-progress')
export class ReadingProgressController {
  constructor(private readonly readingProgressService: ReadingProgressService) {}

  @Get()
  listForUser(
    @Query() query: Record<string, unknown>,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.readingProgressService.listForUser({
      ...query,
      userId: actor.id,
      email: actor.email,
    });
  }

  @Get(':policyId')
  getForUserPolicy(
    @Param('policyId') policyId: string,
    @Query() query: Record<string, unknown>,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.readingProgressService.getForUserPolicy(policyId, {
      ...query,
      userId: actor.id,
      email: actor.email,
    });
  }

  @Put()
  upsertProgress(
    @Body() body: Record<string, unknown>,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.readingProgressService.upsertProgress({
      ...body,
      userId: actor.id,
      email: actor.email,
    });
  }
}
