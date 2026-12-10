import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { CurrentUser, type AuthUser } from '../auth/auth-user';
import { Roles } from '../auth/roles.decorator';
import { BackupsService } from './backups.service';

@Controller('backups')
@Roles(Role.ADMIN)
export class BackupsController {
  constructor(private readonly backups: BackupsService) {}

  @Get('overview')
  overview() {
    return this.backups.overview();
  }

  @Get()
  list() {
    return this.backups.listBackups();
  }

  @Post()
  create(@Body() body: Record<string, unknown>, @CurrentUser() actor: AuthUser) {
    return this.backups.createBackup(body, this.actor(actor));
  }

  @Post('import')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 100 * 1024 * 1024 },
    }),
  )
  import(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.backups.importBackup(file, this.actor(actor));
  }

  @Post(':id/verify')
  verify(@Param('id') id: string) {
    return this.backups.verifyBackup(id);
  }

  @Get(':id/download')
  async download(@Param('id') id: string, @Res() response: Response) {
    const result = await this.backups.downloadBackup(id);
    response.setHeader('Content-Type', 'application/vnd.hinora.backup');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.fileName.replace(/"/g, '')}"`,
    );
    return response.send(result.buffer);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.backups.removeBackup(id);
  }

  @Get('schedules/list')
  schedules() {
    return this.backups.listSchedules();
  }

  @Post('schedules')
  createSchedule(
    @Body() body: Record<string, unknown>,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.backups.createSchedule(body, this.actor(actor));
  }

  @Patch('schedules/:id')
  updateSchedule(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.backups.updateSchedule(id, body);
  }

  @Delete('schedules/:id')
  removeSchedule(@Param('id') id: string) {
    return this.backups.removeSchedule(id);
  }

  @Get('retention/list')
  retention() {
    return this.backups.listRetentionPolicies();
  }

  @Post('retention')
  createRetention(
    @Body() body: Record<string, unknown>,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.backups.createRetentionPolicy(body, this.actor(actor));
  }

  @Patch('retention/:id')
  updateRetention(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.backups.updateRetentionPolicy(id, body);
  }

  @Delete('retention/:id')
  removeRetention(@Param('id') id: string) {
    return this.backups.removeRetentionPolicy(id);
  }

  @Post('restore')
  restore(@Body() body: Record<string, unknown>, @CurrentUser() actor: AuthUser) {
    return this.backups.restore(body, this.actor(actor));
  }

  @Get('exports/list')
  exports() {
    return this.backups.listExports();
  }

  @Get('exports/stats')
  exportStats() {
    return this.backups.exportStats();
  }

  @Post('exports')
  createExport(
    @Body() body: Record<string, unknown>,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.backups.createExport(body, this.actor(actor));
  }

  @Get('exports/:id/download')
  async downloadExport(@Param('id') id: string, @Res() response: Response) {
    const result = await this.backups.downloadExport(id);
    response.setHeader('Content-Type', result.contentType);
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.fileName.replace(/"/g, '')}"`,
    );
    return response.send(result.buffer);
  }

  @Delete('exports/:id')
  removeExport(@Param('id') id: string) {
    return this.backups.removeExport(id);
  }

  private actor(user: AuthUser) {
    return { id: user.id, name: user.email };
  }
}
