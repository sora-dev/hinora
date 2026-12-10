import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { Roles } from '../auth/roles.decorator';
import { AuditService } from './audit.service';

@Controller('audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Roles(Role.ADMIN)
  @Get()
  list(@Query() query: Record<string, string | undefined>) {
    return this.auditService.list(query);
  }

  @Post()
  create(@Body() body: Record<string, unknown>, @Req() request: Request) {
    return this.auditService.recordClientEvent(request, body);
  }
}
