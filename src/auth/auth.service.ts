import { Injectable } from '@nestjs/common';
import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from './session.service';
import { StorageService } from '../storage/storage.service';
import { ConfigService } from '@nestjs/config';
import type { UserLoginDto } from './dto/user-login.dto';
import type { CreateSessionDto } from './dto/create-session.dto';
import type { CreateUserDto } from '../users/dto/create-user.dto';
import * as bcrypt from 'bcrypt';
@Injectable()
export class AuthService {
  private readonly sessionService: SessionService;
  constructor(
    private readonly prisma: PrismaService,
    sessionService: SessionService,
    private readonly storageService: StorageService,
    private readonly configService: ConfigService,
  ) {
    this.sessionService = sessionService;
  }
  /**
   * * Prevents timing attacks by using a dummy hash when the user is not found.
   */
  private readonly DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

  async validateUser(dto: UserLoginDto){
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    const ok = await bcrypt.compare(
      dto.password,
      user?.password ?? this.DUMMY_HASH,
    );
    if (!user || !ok) {
      throw new UnauthorizedException('Invalid Email or Password');
    }
    /**
     * * If you arrive here means the user is valid and you can create a session for the user.
     */
    const userData: CreateSessionDto = {
      userId: user.id,
    };
    const sessionId = this.sessionService.createSession(userData);
    const { password: _password, ...restUser } = user;

    const result = {
      restUser,
      sessionId,
    };
    return result;
  }

  async createUser(dto: CreateUserDto) {
    const { password, ...rest } = dto;

    return this.prisma.user.create({
      data: {
        ...rest,
        password: await bcrypt.hash(password, 12),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        bio: true,
        profilePhoto: true,
        coverPhoto: true,
        createdAt: true,
      },
    });
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        bio: true,
        profilePhoto: true,
        coverPhoto: true,
        createdAt: true,
      },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const bucket = this.configService.get<string>('MINIO_BUCKET_AVATARS')!;
    return {
      ...user,
      profilePhoto: user.profilePhoto
        ? this.storageService.getPublicUrl(bucket, user.profilePhoto)
        : null,
      coverPhoto: user.coverPhoto
        ? this.storageService.getPublicUrl(bucket, user.coverPhoto)
        : null,
    };
  }

  logout(sid: string) {
    if (sid) {
      this.sessionService.destroySession(sid);
    }
  }
}
