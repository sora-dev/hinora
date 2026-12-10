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
import { RolesPermissionsService } from './roles-permissions.service';

@Controller('roles-permissions')
export class RolesPermissionsController {
  constructor(
    private readonly rolesPermissionsService: RolesPermissionsService,
  ) {}

  @Roles(Role.ADMIN)
  @Get('roles')
  listRoles() {
    return this.rolesPermissionsService.listRoles();
  }

  @Roles(Role.ADMIN)
  @Get('roles/:id')
  getRole(@Param('id') id: string) {
    return this.rolesPermissionsService.getRole(id);
  }

  @Roles(Role.ADMIN)
  @Post('roles')
  createRole(@Body() body: Record<string, unknown>) {
    return this.rolesPermissionsService.createRole(body);
  }

  @Roles(Role.ADMIN)
  @Patch('roles/:id')
  updateRole(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.rolesPermissionsService.updateRole(id, body);
  }

  @Roles(Role.ADMIN)
  @Post('roles/:id/clone')
  cloneRole(@Param('id') id: string) {
    return this.rolesPermissionsService.cloneRole(id);
  }

  @Roles(Role.ADMIN)
  @Delete('roles/:id')
  deleteRole(@Param('id') id: string) {
    return this.rolesPermissionsService.deleteRole(id);
  }

  @Roles(Role.ADMIN)
  @Patch('roles/:id/view')
  updateViewPermission(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.rolesPermissionsService.updateViewPermission(id, body);
  }

  @Roles(Role.ADMIN)
  @Patch('roles/:id/permissions')
  updateRolePermissions(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.rolesPermissionsService.updateRolePermissions(id, body);
  }

  @Get('sidebar')
  listSidebarModules(@CurrentUser() actor: AuthUser) {
    return this.rolesPermissionsService.listSidebarModulesForUser(actor.id);
  }

  @Roles(Role.ADMIN)
  @Get('role-titles')
  listRoleTitles() {
    return this.rolesPermissionsService.listRoleTitles();
  }
}
