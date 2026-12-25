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
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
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
import {
  ApiCommonErrors,
  ApiJsonBody,
  ApiJsonResponse,
  ResponseSchemas,
} from '../docs/api-schemas';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiSecurity({}) // public route — no sid cookie required
  @ApiOperation({
    summary: 'Register a new user',
    description:
      'Creates a new user account. Returns the created user with raw MinIO object keys in `profilePhoto`/`coverPhoto` (NOT hydrated to public URLs) and omits the password. This endpoint does NOT create a session or set the `sid` cookie — the client must log in separately.',
  })
  @ApiJsonBody(CreateUserDtoSchema)
  @ApiJsonResponse(
    201,
    ResponseSchemas.RegisteredUser,
    'User created (raw photo keys, no password, no session cookie).',
  )
  @ApiCommonErrors([400, 409])
  register(
    @Body(new ZodValidationPipe(CreateUserDtoSchema)) dto: CreateUserDto,
  ) {
    return this.authService.createUser(dto);
  }

  @UseGuards(SessionGuard)
  @Get('me')
  @ApiOperation({
    summary: 'Get the current authenticated user',
    description:
      'Returns the currently authenticated user based on the `sid` httpOnly session cookie. `profilePhoto` and `coverPhoto` are hydrated to public URLs (not raw MinIO keys). `updatedAt` is not included in this response.',
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.MeUser,
    'Current user (photos hydrated to public URLs).',
  )
  @ApiCommonErrors([401, 404])
  me(@Req() req: AuthedRequest) {
    return this.authService.getMe(req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Log out the current session',
    description:
      'Invalidates the current server-side session (read from the `sid` cookie) and clears the `sid` cookie from the client (`path=/`). Requires an active authenticated session.',
  })
  @ApiJsonResponse(200, ResponseSchemas.Message, 'Session cleared.')
  @ApiCommonErrors([401])
  logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    this.authService.logout(req.cookies['sid']);
    res.clearCookie('sid', { path: '/' });
    return { message: 'Logged out' };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiSecurity({}) // public route — sets the sid cookie
  @ApiOperation({
    summary: 'Log in with email and password',
    description:
      'Validates credentials and creates a server-side session. On success, sets an httpOnly `sid` cookie (`sameSite=lax`, `path=/`, 7-day maxAge; `secure` is false in this environment). The response body is the user object with raw MinIO photo keys (NOT hydrated) and includes `updatedAt`. Password must be at least 8 characters (per login DTO validation).',
  })
  @ApiJsonBody(UserLoginDtoSchema)
  @ApiJsonResponse(
    200,
    ResponseSchemas.LoginUser,
    'Authenticated user (raw photo keys, includes updatedAt). Sets `sid` httpOnly cookie.',
  )
  @ApiCommonErrors([400, 401])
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
