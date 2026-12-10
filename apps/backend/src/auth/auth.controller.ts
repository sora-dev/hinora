import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { CurrentUser, type AuthUser } from './auth-user';
import { Public } from './public.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  login(@Body() body: Record<string, unknown>, @Req() request: Request) {
    return this.authService.login(body, this.toRequestMeta(request));
  }

  @Public()
  @Post('mfa/verify')
  verifyMfa(@Body() body: Record<string, unknown>, @Req() request: Request) {
    return this.authService.verifyEmailOtp(body, this.toRequestMeta(request));
  }

  @Public()
  @Post('mfa/resend')
  resendMfa(@Body() body: Record<string, unknown>, @Req() request: Request) {
    return this.authService.resendEmailOtp(body, this.toRequestMeta(request));
  }

  @Post('mfa/email/enroll')
  enrollEmailMfa(@CurrentUser() user: AuthUser) {
    return this.authService.enrollEmailMfa(user.id);
  }

  @Public()
  @Post('mfa/email/confirm')
  confirmEmailMfa(@Body() body: Record<string, unknown>) {
    return this.authService.confirmEmailMfa(body);
  }

  @Post('mfa/email/disable')
  disableEmailMfa(
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.authService.disableEmailMfa(user.id, body);
  }

  @Get('activity')
  listActivity(@CurrentUser() user: AuthUser) {
    return this.authService.listActivity(user.id);
  }

  @Post('activity/export')
  recordExport(@CurrentUser() user: AuthUser) {
    return this.authService.recordExport(user.id);
  }

  @Get('sessions')
  listSessions(
    @CurrentUser() user: AuthUser,
    @Query() query: Record<string, string | undefined>,
  ) {
    return this.authService.listSessions(user.id, query.sessionId);
  }

  @Post('sessions/touch')
  touchSession(
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
    @Req() request: Request,
  ) {
    return this.authService.touchSession(user.id, body, this.toRequestMeta(request));
  }

  @Post('sessions/revoke-others')
  revokeOtherSessions(
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.authService.revokeOtherSessions(user.id, body);
  }

  @Post('sessions/:id/revoke')
  revokeSession(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.authService.revokeSession(user.id, id, body);
  }

  @Post('logout')
  logout(@CurrentUser() user: AuthUser, @Body() body: Record<string, unknown>) {
    return this.authService.logout(user.id, body);
  }

  private toRequestMeta(request: Request) {
    return {
      headers: request.headers as Record<string, string | string[] | undefined>,
      ip: request.ip || request.socket?.remoteAddress || '',
    };
  }
}
