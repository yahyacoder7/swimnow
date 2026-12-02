import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { Request } from 'express';
import { SessionService } from '../../../auth/session.service';
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();

    const cookie = req.cookies['sid'];
    const ok = this.sessions.getUserId(cookie) ? true : false;
    if (!ok) {
      throw new UnauthorizedException('Invalid Session');
    }

    return true;
  }
}
