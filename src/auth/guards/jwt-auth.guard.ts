import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { unauthorized } from '../../common/errors/app-error';
import type { AppRequest } from '../../common/tenancy/app-request';
import { IS_PUBLIC_KEY } from '../../common/tenancy/tenancy.decorators';
import { UsersService } from '../../users/users.service';
import type { AccessTokenPayload } from '../token.service';

/**
 * Guard global: toda ruta exige `Authorization: Bearer <accessToken>` salvo
 * `@Public()`. Pone `req.user = { id, sessionId }`.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AppRequest>();
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      throw unauthorized('unauthenticated', 'Missing access token');
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw unauthorized('unauthenticated', 'Invalid or expired access token');
    }

    if (!(await this.users.isActive(payload.sub))) {
      throw unauthorized('userInactive', 'User is not active');
    }

    request.user = { id: payload.sub, sessionId: payload.sid };
    return true;
  }
}
