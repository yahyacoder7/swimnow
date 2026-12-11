import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { UpdateUserDto } from './dto/update-user.dto';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly configService: ConfigService,
  ) {}

  findAll() {
    const users = this.prisma.user.findMany();
    return users;
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: id,
      },
    });
    console.log('user:', user);
    return user;
  }
  update(id: string, updateUser: UpdateUserDto) {
    if (updateUser == null) {
      throw new Error('updateUser is null');
    }
    const user = this.prisma.user.update({
      where: {
        id: id,
      },
      data: updateUser,
    });
    return user;
  }

  remove(id: string) {
    const user = this.prisma.user.delete({
      where: {
        id: id,
      },
    });
    return user;
  }

  async getUserPosts(id: string) {
    const posts = await this.prisma.post.findMany({
      where: {
        userId: id,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
    return posts;
  }

  async updateAvatar(userId: string, file: Express.Multer.File) {
    if (!userId) {
      throw new UnauthorizedException('User not authenticated');
    }
    if (!file) {
      throw new BadRequestException('avatar image is required');
    }
    const bucketName = this.configService.get<string>('MINIO_BUCKET_AVATARS');
    if (!bucketName) {
      throw new Error(
        'MINIO_BUCKET_AVATARS is not defined in the environment variables',
      );
    }
    const contentType = file.mimetype;
    const ext = contentType.split('/')[1]; // Real: image/png, image/jpeg, etc. We want the extension only -> png, jpeg, etc.
    const key = `${userId}/${randomUUID()}.${ext}`;
    const buffer = file.buffer;

    await this.storageService.uploadFile(bucketName!, key, buffer, contentType);

    await this.prisma.user.update({
      where: { id: userId },
      data: { profilePhoto: key },
      select: {
        profilePhoto: true,
      },
    });

    const avatar = this.storageService.getPublicUrl(bucketName, key);
    return avatar;
  }
}
