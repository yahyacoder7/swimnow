import { Body, Controller, Post, Res } from '@nestjs/common';
import { AuthService } from './auth.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe-';
import { UserLoginDtoSchema } from './dto/user-login.dto';
import type { UserLoginDto } from './dto/user-login.dto';
import type { Response } from 'express';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}
  @Post('login')
  async validate(
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(UserLoginDtoSchema)) dto: UserLoginDto,
  ) {
    const result = await this.authService.validateUser(dto);
    res.cookie('sid', result.sessionId, {
      httpOnly: true,
      secure: true,
      maxAge: 604800000,
    });
    return result;
  }
}
