import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { RolesPermissionsService } from '../roles-permissions/roles-permissions.service';
import { ADMIN_PORTAL_KEY } from './admin-portal.decorator';
import type { AuthUser } from './auth-user';
import { IS_PUBLIC_KEY } from './public.decorator';

@Injectable()
export class AdminPortalGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rolesPermissions: RolesPermissionsService,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return true;
    }

    const required = this.reflector.getAllAndOverride<boolean>(ADMIN_PORTAL_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;
    if (!user) {
      throw new NotFoundException();
    }
    if (user.role === Role.ADMIN) {
      return true;
    }

    const allowed = await this.rolesPermissions.actorHasAdminPortal(user.id);
    if (!allowed) {
      throw new NotFoundException();
    }
    return true;
  }
}
