import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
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
import { PoliciesService } from './policies.service';
import {
  policyFileResponseHeaders,
  policyUploadFileFilter,
} from './policy-upload';

const policyUploadStorage = memoryStorage();
const policyUploadInterceptor = FileInterceptor('file', {
  storage: policyUploadStorage,
  limits: {
    fileSize: 50 * 1024 * 1024,
  },
  fileFilter: policyUploadFileFilter,
});

@Controller('policies')
export class PoliciesController {
  constructor(private readonly policiesService: PoliciesService) {}

  @Get()
  listPolicies(
    @Query() query: Record<string, string | undefined>,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.policiesService.listPolicies(query, actor);
  }

  @Roles(Role.ADMIN)
  @Post('extract-preview')
  @UseInterceptors(policyUploadInterceptor)
  extractPreview(@UploadedFile() file: Express.Multer.File | undefined) {
    return this.policiesService.extractPreview(file);
  }

  @Roles(Role.ADMIN)
  @Post('upload')
  @UseInterceptors(policyUploadInterceptor)
  uploadPolicy(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    return this.policiesService.uploadPolicy(file, body);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  @UseInterceptors(policyUploadInterceptor)
  updatePolicy(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    return this.policiesService.updatePolicy(id, file, body);
  }

  @Get(':id/file')
  async getPolicyFile(
    @Param('id') id: string,
    @Query() query: Record<string, string | undefined>,
    @CurrentUser() actor: AuthUser,
    @Res() response: Response,
  ) {
    const result = await this.policiesService.getPolicyFile(id, query, actor);

    if (result.kind === 'redirect') {
      return response.redirect(result.url);
    }

    const headers = policyFileResponseHeaders(result.fileName, result.contentType);
    response.setHeader('Content-Type', headers.contentType);
    response.setHeader('Content-Disposition', headers.contentDisposition);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return response.send(result.buffer);
  }

  @Roles(Role.ADMIN)
  @Post(':id/reanalyze')
  reanalyzePolicy(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.policiesService.reanalyzePolicy(id, body);
  }

  @Get(':id')
  getPolicy(
    @Param('id') id: string,
    @Query() query: Record<string, string | undefined>,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.policiesService.getPolicyById(id, query, actor);
  }
}
