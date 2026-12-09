import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RolesPermissionsService } from '../roles-permissions/roles-permissions.service';
import { DeviceInfoService } from './device-info.service';
import { ActivityService } from '../activity/activity.service';
import { OrganizationSettingsService } from '../organization-settings/organization-settings.service';
import { MailService } from '../mail/mail.service';
import { UserActivityKind, UserActivityStatus } from '@prisma/client';

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_MS = 45 * 1000;
const OTP_MAX_ATTEMPTS = 5;

type RequestMeta = {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly rolesPermissionsService: RolesPermissionsService,
    private readonly deviceInfoService: DeviceInfoService,
    private readonly activityService: ActivityService,
    private readonly organizationSettings: OrganizationSettingsService,
    private readonly mailService: MailService,
  ) {}

  async login(body: Record<string, unknown>, requestMeta: RequestMeta) {
    const email = this.readRequiredString(body.email, 'email').toLowerCase();
    const password = this.readRequiredString(body.password, 'password');

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const passwordMatches = await bcrypt.compare(password, user.password);

    const security = await this.organizationSettings.getSecuritySettings();
    const lockoutMinutes = Number.parseInt(security.lockoutDuration, 10) || 15;
    const maxAttempts = Number.parseInt(security.maxLoginAttempts, 10) || 5;
    const maxSessions = Number.parseInt(security.maxConcurrentSessions, 10) || 2;

    if (!passwordMatches) {
      await this.activityService.recordKind(user.id, UserActivityKind.FAILED_LOGIN, {
        status: UserActivityStatus.FAILED,
        device: this.readDevicePayload(body, requestMeta),
      });
      await this.lockIfTooManyFailures(user.id, maxAttempts, lockoutMinutes);
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.status === UserStatus.LOCKED) {
      const unlocked = await this.unlockIfLockoutExpired(user.id, lockoutMinutes);
      if (!unlocked) {
        throw new ForbiddenException(
          'Your account is locked. Please contact an administrator.',
        );
      }
      user.status = UserStatus.ACTIVE;
    }

    if (user.status === UserStatus.INACTIVE) {
      throw new ForbiddenException(
        'Your account is inactive. Please contact an administrator.',
      );
    }

    if (this.requiresEmailMfa(user, security.mfaPolicy)) {
      const challenge = await this.issueEmailOtp(user.id, user.email, 'login');
      return {
        mfaRequired: true,
        mfaToken: challenge.mfaToken,
        emailHint: this.maskEmail(user.email),
        ...(challenge.debugCode ? { debugCode: challenge.debugCode } : {}),
      };
    }

    return this.completeLogin(user.id, body, requestMeta, maxSessions);
  }

  async verifyEmailOtp(body: Record<string, unknown>, requestMeta: RequestMeta) {
    const mfaToken = this.readRequiredField(body.mfaToken, 'mfaToken');
    const code = this.readRequiredField(body.code, 'code').replace(/\s/g, '');
    const pending = await this.readPendingMfa(mfaToken);
    await this.consumeEmailOtp(pending.sub, pending.purpose, code);

    if (pending.purpose === 'enroll') {
      const user = await this.prisma.user.update({
        where: { id: pending.sub },
        data: { mfaEmailEnabled: true },
        select: { id: true, mfaEmailEnabled: true, email: true },
      });
      return {
        mfaEmailEnabled: user.mfaEmailEnabled,
        emailHint: this.maskEmail(user.email),
      };
    }

    const security = await this.organizationSettings.getSecuritySettings();
    const maxSessions = Number.parseInt(security.maxConcurrentSessions, 10) || 2;
    return this.completeLogin(pending.sub, body, requestMeta, maxSessions);
  }

  async resendEmailOtp(body: Record<string, unknown>) {
    const mfaToken = this.readRequiredField(body.mfaToken, 'mfaToken');
    const pending = await this.readPendingMfa(mfaToken);
    const user = await this.prisma.user.findUnique({
      where: { id: pending.sub },
      select: { id: true, email: true },
    });
    if (!user) {
      throw new UnauthorizedException('Verification expired. Sign in again.');
    }
    const challenge = await this.issueEmailOtp(user.id, user.email, pending.purpose);
    return {
      mfaRequired: true,
      mfaToken: challenge.mfaToken,
      emailHint: this.maskEmail(user.email),
      ...(challenge.debugCode ? { debugCode: challenge.debugCode } : {}),
    };
  }

  async enrollEmailMfa(body: Record<string, unknown>) {
    const userId = this.readRequiredField(body.userId, 'userId');
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, mfaEmailEnabled: true },
    });
    if (!user) {
      throw new NotFoundException('User was not found.');
    }
    if (user.mfaEmailEnabled) {
      return {
        mfaEmailEnabled: true,
        emailHint: this.maskEmail(user.email),
      };
    }
    const challenge = await this.issueEmailOtp(user.id, user.email, 'enroll');
    return {
      mfaRequired: true,
      mfaToken: challenge.mfaToken,
      emailHint: this.maskEmail(user.email),
      ...(challenge.debugCode ? { debugCode: challenge.debugCode } : {}),
    };
  }

  async confirmEmailMfa(body: Record<string, unknown>) {
    return this.verifyEmailOtp(body, { headers: {}, ip: '' });
  }

  async disableEmailMfa(body: Record<string, unknown>) {
    const userId = this.readRequiredField(body.userId, 'userId');
    const password = this.readRequiredString(body.password, 'password');
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User was not found.');
    }

    const security = await this.organizationSettings.getSecuritySettings();
    if (this.mfaForcedByPolicy(user.role, security.mfaPolicy)) {
      throw new BadRequestException(
        'Your organization requires email codes. This cannot be turned off.',
      );
    }

    const passwordMatches = await bcrypt.compare(password, user.password);
    if (!passwordMatches) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { mfaEmailEnabled: false },
    });
    await this.prisma.emailOtp.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    return { mfaEmailEnabled: false };
  }

  async listSessions(query: Record<string, string | undefined>) {
    const userId = this.readRequiredField(query.userId, 'userId');
    const currentSessionId = query.sessionId?.trim() || undefined;

    const sessions = await this.prisma.userSession.findMany({
      where: { userId, revokedAt: null },
      orderBy: { lastActiveAt: 'desc' },
    });

    const currentSession =
      sessions.find((session) => session.id === currentSessionId) ?? null;
    const otherSessions = sessions.filter(
      (session) => session.id !== currentSession?.id,
    );

    return {
      currentSession: currentSession
        ? this.serializeSession(currentSession, true)
        : null,
      otherSessions: otherSessions.map((session) =>
        this.serializeSession(session, false),
      ),
      totalDevices: sessions.length,
    };
  }

  async touchSession(body: Record<string, unknown>, requestMeta: RequestMeta) {
    const userId = this.readRequiredField(body.userId, 'userId');
    const session = await this.captureSession(userId, body, requestMeta, {
      sessionId:
        typeof body.sessionId === 'string' ? body.sessionId.trim() : undefined,
    });

    return this.serializeSession(session, true);
  }

  async revokeSession(sessionId: string, body: Record<string, unknown>) {
    const userId = this.readRequiredField(body.userId, 'userId');
    const currentSessionId =
      typeof body.sessionId === 'string' ? body.sessionId.trim() : '';

    if (sessionId === currentSessionId) {
      throw new BadRequestException(
        'Use sign out to end your current session.',
      );
    }

    const session = await this.prisma.userSession.findFirst({
      where: { id: sessionId, userId, revokedAt: null },
    });

    if (!session) {
      throw new NotFoundException('Session was not found.');
    }

    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    void this.activityService.recordKind(userId, UserActivityKind.DEVICE, {
      title: 'Signed Out a Device',
      description: `${session.deviceName} was signed out`,
      device: {
        deviceName: session.deviceName,
        deviceType: session.deviceType,
        browser: session.browser,
        os: session.os,
        ipAddress: session.ipAddress,
        location: session.location,
      },
    });

    return { ok: true };
  }

  async revokeOtherSessions(body: Record<string, unknown>) {
    const userId = this.readRequiredField(body.userId, 'userId');
    const currentSessionId = this.readRequiredField(body.sessionId, 'sessionId');

    await this.prisma.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        id: { not: currentSessionId },
      },
      data: { revokedAt: new Date() },
    });
    void this.activityService.recordKind(userId, UserActivityKind.DEVICE, {
      title: 'Other Devices Signed Out',
      description: 'All other signed-in devices were signed out',
    });

    return { ok: true };
  }

  async logout(body: Record<string, unknown>) {
    const userId = this.readRequiredField(body.userId, 'userId');
    const sessionId =
      typeof body.sessionId === 'string' ? body.sessionId.trim() : '';

    if (sessionId) {
      const session = await this.prisma.userSession.findFirst({
        where: { id: sessionId, userId, revokedAt: null },
      });
      await this.prisma.userSession.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      void this.activityService.recordKind(userId, UserActivityKind.LOGOUT, {
        device: session
          ? {
              deviceName: session.deviceName,
              deviceType: session.deviceType,
              browser: session.browser,
              os: session.os,
              ipAddress: session.ipAddress,
              location: session.location,
            }
          : undefined,
      });
    }

    return { ok: true };
  }

  async listActivity(query: Record<string, string | undefined>) {
    const userId = this.readRequiredField(query.userId, 'userId');
    return this.activityService.listForUser(userId);
  }

  async recordExport(body: Record<string, unknown>) {
    const userId = this.readRequiredField(body.userId, 'userId');
    await this.activityService.recordKind(userId, UserActivityKind.EXPORT);
    return { ok: true };
  }

  private async unlockIfLockoutExpired(userId: string, lockoutMinutes: number) {
    const lastFailure = await this.prisma.userActivity.findFirst({
      where: { userId, kind: UserActivityKind.FAILED_LOGIN },
      orderBy: { createdAt: 'desc' },
    });

    if (!lastFailure) {
      return false;
    }

    if (Date.now() - lastFailure.createdAt.getTime() < lockoutMinutes * 60_000) {
      return false;
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { status: UserStatus.ACTIVE },
    });
    return true;
  }

  private async lockIfTooManyFailures(
    userId: string,
    maxAttempts: number,
    lockoutMinutes: number,
  ) {
    const since = new Date(Date.now() - lockoutMinutes * 60_000);
    const failures = await this.prisma.userActivity.count({
      where: {
        userId,
        kind: UserActivityKind.FAILED_LOGIN,
        createdAt: { gte: since },
      },
    });

    if (failures >= maxAttempts) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { status: UserStatus.LOCKED },
      });
    }
  }

  private async enforceConcurrentSessionLimit(
    userId: string,
    currentSessionId: string,
    maxSessions: number,
  ) {
    const sessions = await this.prisma.userSession.findMany({
      where: { userId, revokedAt: null },
      orderBy: { lastActiveAt: 'asc' },
    });

    if (sessions.length <= maxSessions) {
      return;
    }

    const extra = sessions
      .filter((session) => session.id !== currentSessionId)
      .slice(0, sessions.length - maxSessions);

    if (extra.length === 0) {
      return;
    }

    await this.prisma.userSession.updateMany({
      where: { id: { in: extra.map((session) => session.id) } },
      data: { revokedAt: new Date() },
    });
  }

  private async captureSession(
    userId: string,
    body: Record<string, unknown>,
    requestMeta: RequestMeta,
    options?: { sessionId?: string },
  ) {
    const device = this.readDevicePayload(body, requestMeta);
    const ipAddress = this.deviceInfoService.getClientIp(
      requestMeta.headers,
      requestMeta.ip,
    );
    const now = new Date();

    const existing = await this.findReusableSession(
      userId,
      options?.sessionId,
      device.fingerprint,
    );

    if (existing) {
      const location =
        existing.ipAddress === ipAddress && existing.location
          ? existing.location
          : await this.deviceInfoService.resolveLocation(ipAddress);

      return this.prisma.userSession.update({
        where: { id: existing.id },
        data: {
          fingerprint: device.fingerprint || existing.fingerprint,
          deviceName: device.deviceName,
          deviceType: device.deviceType,
          browser: device.browser,
          os: device.os,
          userAgent: device.userAgent,
          ipAddress: ipAddress || existing.ipAddress,
          location,
          lastActiveAt: now,
        },
      });
    }

    const location = await this.deviceInfoService.resolveLocation(ipAddress);

    return this.prisma.userSession.create({
      data: {
        userId,
        fingerprint: device.fingerprint,
        deviceName: device.deviceName,
        deviceType: device.deviceType,
        browser: device.browser,
        os: device.os,
        userAgent: device.userAgent,
        ipAddress,
        location,
        firstLoginAt: now,
        lastActiveAt: now,
      },
    });
  }

  private async findReusableSession(
    userId: string,
    sessionId?: string,
    fingerprint?: string,
  ) {
    if (sessionId) {
      const byId = await this.prisma.userSession.findFirst({
        where: { id: sessionId, userId, revokedAt: null },
      });
      if (byId) {
        return byId;
      }
    }

    if (fingerprint) {
      return this.prisma.userSession.findFirst({
        where: { userId, fingerprint, revokedAt: null },
        orderBy: { lastActiveAt: 'desc' },
      });
    }

    return null;
  }

  private readDevicePayload(
    body: Record<string, unknown>,
    requestMeta: RequestMeta,
  ) {
    const userAgent =
      this.readOptionalString(body.userAgent) ||
      this.readHeader(requestMeta.headers, 'user-agent');
    const parsed = this.deviceInfoService.parseUserAgent(userAgent);
    const platform = this.readOptionalString(body.platform);
    const os = this.refineOs(
      this.readOptionalString(body.os) || parsed.os,
      platform,
    );
    const deviceType =
      this.readOptionalString(body.deviceType) || parsed.deviceType;
    const deviceName =
      this.readOptionalString(body.deviceName) ||
      this.refineDeviceName(parsed.deviceName, os, deviceType);

    return {
      fingerprint: this.readOptionalString(body.fingerprint),
      userAgent,
      deviceName,
      deviceType,
      browser: this.readOptionalString(body.browser) || parsed.browser,
      os,
    };
  }

  private refineOs(os: string, platform?: string) {
    if (!platform) {
      return os;
    }
    if (/Mac/i.test(platform) && os === 'Unknown OS') {
      return 'macOS';
    }
    if (/Win/i.test(platform) && os === 'Unknown OS') {
      return 'Windows';
    }
    return os;
  }

  private refineDeviceName(deviceName: string, os: string, deviceType: string) {
    if (deviceName === 'Mac' && (deviceType === 'laptop' || os.includes('macOS'))) {
      return 'Mac (macOS)';
    }
    return deviceName;
  }

  private serializeSession(
    session: {
      id: string;
      deviceName: string;
      deviceType: string;
      browser: string;
      os: string;
      userAgent: string;
      ipAddress: string;
      location: string;
      firstLoginAt: Date;
      lastActiveAt: Date;
    },
    isCurrent: boolean,
  ) {
    return {
      id: session.id,
      deviceName: session.deviceName,
      deviceType: session.deviceType,
      browser: session.browser,
      os: session.os,
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
      location: session.location,
      firstLoginAt: session.firstLoginAt.toISOString(),
      lastActiveAt: session.lastActiveAt.toISOString(),
      isCurrent,
    };
  }

  private readOptionalString(value: unknown) {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  private readRequiredField(value: unknown, fieldName: string) {
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(`${fieldName} is required.`);
    }
    return value.trim();
  }

  private readHeader(
    headers: Record<string, string | string[] | undefined>,
    name: string,
  ) {
    const value = headers[name] ?? headers[name.toLowerCase()];
    if (Array.isArray(value)) {
      return value[0]?.trim() ?? '';
    }
    return value?.trim() ?? '';
  }

  private readRequiredString(value: unknown, fieldName: string) {
    if (typeof value !== 'string' || !value.trim()) {
      throw new UnauthorizedException(`${fieldName} is required.`);
    }

    return value.trim();
  }

  private requiresEmailMfa(
    user: { role: Role; mfaEmailEnabled: boolean },
    policy: string,
  ) {
    return this.mfaForcedByPolicy(user.role, policy) || user.mfaEmailEnabled;
  }

  private mfaForcedByPolicy(role: Role, policy: string) {
    if (policy === 'all') {
      return true;
    }
    return policy === 'admins' && role === Role.ADMIN;
  }

  private async completeLogin(
    userId: string,
    body: Record<string, unknown>,
    requestMeta: RequestMeta,
    maxSessions: number,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Verification expired. Sign in again.');
    }

    const redirectTo = await this.rolesPermissionsService.resolveLoginRedirect(
      user.roleTitle,
      user.role,
    );

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const session = await this.captureSession(updatedUser.id, body, requestMeta);
    await this.enforceConcurrentSessionLimit(
      updatedUser.id,
      session.id,
      maxSessions,
    );
    void this.activityService.recordKind(updatedUser.id, UserActivityKind.LOGIN, {
      device: {
        deviceName: session.deviceName,
        deviceType: session.deviceType,
        browser: session.browser,
        os: session.os,
        ipAddress: session.ipAddress,
        location: session.location,
      },
    });

    const payload = {
      sub: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role,
      status: updatedUser.status,
      sessionId: session.id,
    };

    return {
      accessToken: await this.jwtService.signAsync(payload),
      sessionId: session.id,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        username: updatedUser.username,
        firstName: updatedUser.firstName,
        lastName: updatedUser.lastName,
        fullName: `${updatedUser.firstName} ${updatedUser.lastName}`.trim(),
        department: updatedUser.department,
        role: updatedUser.role,
        roleTitle: updatedUser.roleTitle,
        status: updatedUser.status,
        mustChangePassword: updatedUser.mustChangePassword,
        lastLoginAt: updatedUser.lastLoginAt,
      },
      redirectTo,
    };
  }

  private async issueEmailOtp(
    userId: string,
    email: string,
    purpose: 'login' | 'enroll',
  ) {
    const latest = await this.prisma.emailOtp.findFirst({
      where: { userId, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (
      latest &&
      Date.now() - latest.createdAt.getTime() < OTP_RESEND_MS
    ) {
      throw new BadRequestException(
        'Please wait a moment before requesting another code.',
      );
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const codeHash = await bcrypt.hash(code, 10);
    await this.prisma.emailOtp.updateMany({
      where: { userId, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    await this.prisma.emailOtp.create({
      data: {
        userId,
        purpose,
        codeHash,
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    });

    const delivery = await this.mailService.sendOtpEmail({
      to: email,
      code,
      purpose,
    });
    const mfaToken = await this.jwtService.signAsync(
      { sub: userId, purpose },
      { expiresIn: '10m' },
    );

    return {
      mfaToken,
      debugCode:
        !delivery.delivered && process.env.NODE_ENV !== 'production'
          ? code
          : undefined,
    };
  }

  private async readPendingMfa(mfaToken: string) {
    try {
      const payload = await this.jwtService.verifyAsync<{
        sub?: string;
        purpose?: string;
      }>(mfaToken);
      if (
        !payload.sub ||
        (payload.purpose !== 'login' && payload.purpose !== 'enroll')
      ) {
        throw new UnauthorizedException('Invalid verification session.');
      }
      return {
        sub: payload.sub,
        purpose: payload.purpose as 'login' | 'enroll',
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException(
        'Verification expired. Sign in again.',
      );
    }
  }

  private async consumeEmailOtp(
    userId: string,
    purpose: 'login' | 'enroll',
    code: string,
  ) {
    if (!/^\d{6}$/.test(code)) {
      throw new BadRequestException('Enter the 6-digit code from your email.');
    }

    const otp = await this.prisma.emailOtp.findFirst({
      where: { userId, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp || otp.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException(
        'That code has expired. Request a new one.',
      );
    }
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw new UnauthorizedException(
        'Too many attempts. Request a new code.',
      );
    }

    const matches = await bcrypt.compare(code, otp.codeHash);
    if (!matches) {
      await this.prisma.emailOtp.update({
        where: { id: otp.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('Invalid verification code.');
    }

    await this.prisma.emailOtp.update({
      where: { id: otp.id },
      data: { consumedAt: new Date() },
    });
  }

  private maskEmail(email: string) {
    const [local, domain] = email.split('@');
    if (!domain) {
      return '***';
    }
    const visible = local.slice(0, 1) || '*';
    return `${visible}***@${domain}`;
  }
}
