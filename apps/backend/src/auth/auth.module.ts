import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { OrganizationSettingsModule } from '../organization-settings/organization-settings.module';
import { RolesPermissionsModule } from '../roles-permissions/roles-permissions.module';
import { AuthRateLimitService } from './auth-rate-limit.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { DeviceInfoService } from './device-info.service';
import { AdminPortalGuard } from './admin-portal.guard';
import { BindActorHeadersInterceptor } from './bind-actor-headers.interceptor';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtStrategy } from './jwt.strategy';
import { ACCESS_JWT_AUDIENCE, JWT_ISSUER, getAccessJwtSecret } from './jwt-secrets';
import { RolesGuard } from './roles.guard';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: getAccessJwtSecret(),
        signOptions: {
          expiresIn: (process.env.JWT_EXPIRES_IN || '7d') as never,
          audience: ACCESS_JWT_AUDIENCE,
          issuer: JWT_ISSUER,
        },
      }),
    }),
    RolesPermissionsModule,
    OrganizationSettingsModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    DeviceInfoService,
    JwtStrategy,
    AuthRateLimitService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AdminPortalGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: BindActorHeadersInterceptor,
    },
  ],
})
export class AuthModule {}
