import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Observable } from 'rxjs';
import type { AuthUser } from './auth-user';

const ACTOR_HEADERS = [
  'x-hinora-user-id',
  'x-hinora-user-email',
  'x-hinora-user-name',
] as const;

@Injectable()
export class BindActorHeadersInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<
      Request & { user?: AuthUser }
    >();

    for (const header of ACTOR_HEADERS) {
      delete request.headers[header];
    }

    if (request.user) {
      request.headers['x-hinora-user-id'] = request.user.id;
      request.headers['x-hinora-user-email'] = request.user.email;
    }

    return next.handle();
  }
}
