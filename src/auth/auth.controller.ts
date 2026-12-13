import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe-';
import { UserLoginDtoSchema } from './dto/user-login.dto';
import type { UserLoginDto } from './dto/user-login.dto';
import {
  CreateUserDtoSchema,
  type CreateUserDto,
} from '../users/dto/create-user.dto';
import { SessionGuard } from '../common/guards/session/session.guard';
import type { AuthedRequest } from '../common/guards/session/session.guard';
import type { Response } from 'express';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(
    @Body(new ZodValidationPipe(CreateUserDtoSchema)) dto: CreateUserDto,
  ) {
    return this.authService.createUser(dto);
  }

  @UseGuards(SessionGuard)
  @Get('me')
  me(@Req() req: AuthedRequest) {
    return this.authService.getMe(req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    this.authService.logout(req.cookies['sid']);
    res.clearCookie('sid', { path: '/' });
    return { message: 'Logged out' };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async validate(
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(UserLoginDtoSchema)) dto: UserLoginDto,
  ) {
    const result = await this.authService.validateUser(dto);
    res.cookie('sid', result.sessionId, {
      httpOnly: true,
      secure: false, // true only in production (HTTPS)
      sameSite: 'lax',
      path: '/',
      maxAge: 604800000,
    });
    return result.restUser;
  }
}
