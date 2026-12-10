import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Role, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ACCESS_JWT_AUDIENCE, JWT_ISSUER, getAccessJwtSecret } from './jwt-secrets';
import type { AuthUser } from './auth-user';

type AccessTokenPayload = {
  sub?: string;
  email?: string;
  role?: Role;
  sessionId?: string;
  aud?: string;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getAccessJwtSecret(),
      audience: ACCESS_JWT_AUDIENCE,
      issuer: JWT_ISSUER,
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AuthUser> {
    if (!payload.sub) {
      throw new UnauthorizedException('Invalid sign-in token.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, status: true },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Your session is no longer valid. Sign in again.');
    }

    if (!payload.sessionId) {
      throw new UnauthorizedException('Your session is no longer valid. Sign in again.');
    }

    const session = await this.prisma.userSession.findUnique({
      where: { id: payload.sessionId },
      select: { id: true, userId: true, revokedAt: true },
    });

    if (!session || session.userId !== user.id || session.revokedAt) {
      throw new UnauthorizedException('Your session is no longer valid. Sign in again.');
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      sessionId: session.id,
    };
  }
}
