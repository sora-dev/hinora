import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { memoryStorage } from 'multer';
import { CurrentUser, type AuthUser } from '../auth/auth-user';
import { Roles } from '../auth/roles.decorator';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Roles(Role.ADMIN)
  @Get()
  listUsers(@Query() query: Record<string, string | undefined>) {
    return this.usersService.listUsers(query);
  }

  @Get(':id')
  getUser(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    return this.usersService.getUser(id, actor);
  }

  @Roles(Role.ADMIN)
  @Post()
  createUser(@Body() body: Record<string, unknown>) {
    return this.usersService.createUser(body);
  }

  @Roles(Role.ADMIN)
  @Post('import')
  importUsers(@Body() body: Record<string, unknown>) {
    return this.usersService.importUsers(body);
  }

  @Roles(Role.ADMIN)
  @Post(':id/reset-mfa')
  resetMfa(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    return this.usersService.resetMfa(id, actor);
  }

  @Post(':id/avatar')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 2 * 1024 * 1024,
      },
    }),
  )
  uploadAvatar(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.usersService.uploadAvatar(id, file, actor);
  }

  @Patch(':id')
  updateUser(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.usersService.updateUser(id, body, actor);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.usersService.updateStatus(id, body);
  }

  @Patch(':id/password')
  updatePassword(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.usersService.updatePassword(id, body, actor);
  }
}
