import { Module } from '@nestjs/common';
import { OrganizationSettingsModule } from '../organization-settings/organization-settings.module';
import { RolesPermissionsModule } from '../roles-permissions/roles-permissions.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [RolesPermissionsModule, OrganizationSettingsModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
