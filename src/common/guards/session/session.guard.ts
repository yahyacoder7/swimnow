import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { SessionService } from '../../../auth/session.service';

export type AuthedRequest = Request & {user?: { id: string }};
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();

    const sid = req.cookies['sid'];
    const userId = sid ? this.sessions.getUserId(sid) : null;
    if (!userId) {
      throw new UnauthorizedException('Invalid Session');
    }
req.user = { id: userId };
    return true;
  }
}
