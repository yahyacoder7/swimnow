import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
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

  async findAll(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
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

  async findOne(id: string, userId: string) {
    if (id !== userId) {
      throw new ForbiddenException('You can only access your own profile');
    }
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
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
  async update(id: string, userId: string, updateUser: UpdateUserDto) {
    if (id !== userId) {
      throw new ForbiddenException('You can only update your own profile');
    }
    const user = await this.prisma.user.update({
      where: { id },
      data: updateUser,
      select: {
        id: true,
        email: true,
        bio: true,
        profilePhoto: true,
        coverPhoto: true,
        createdAt: true,
      },
    });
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

  async remove(id: string, userId: string) {
    if (id !== userId) {
      throw new ForbiddenException('You can only delete your own account');
    }
    const user = await this.prisma.user.delete({
      where: { id },
      select: {
        id: true,
        email: true,
        bio: true,
        profilePhoto: true,
        coverPhoto: true,
        createdAt: true,
      },
    });
    const bucket = this.configService.get<string>('MINIO_BUCKET_AVATARS')!;
    if (user.profilePhoto) {
      await this.storageService
        .delete(bucket, user.profilePhoto)
        .catch(() => undefined);
    }
    if (user.coverPhoto) {
      await this.storageService
        .delete(bucket, user.coverPhoto)
        .catch(() => undefined);
    }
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

  async getUserPosts(id: string, userId: string) {
    if (id !== userId) {
      throw new ForbiddenException('You can only access your own posts');
    }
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

    // 1. remember the old key before the DB pointer is overwritten
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { profilePhoto: true },
    });

    // 2. upload the new file
    await this.storageService.uploadFile(bucketName!, key, buffer, contentType);

    // 3. point the DB at the new key
    await this.prisma.user.update({
      where: { id: userId },
      data: { profilePhoto: key },
      select: {
        profilePhoto: true,
      },
    });

    // 4. delete the previous file (never fail the request for this)
    if (current?.profilePhoto) {
      await this.storageService
        .delete(bucketName, current.profilePhoto)
        .catch(() => undefined);
    }

    const avatar = this.storageService.getPublicUrl(bucketName, key);
    return avatar;
  }

  async updateCover(userId: string, file: Express.Multer.File) {
    if (!userId) {
      throw new UnauthorizedException('User not authenticated');
    }
    if (!file) {
      throw new BadRequestException('cover image is required');
    }
    const bucketName = this.configService.get<string>('MINIO_BUCKET_AVATARS');
    if (!bucketName) {
      throw new Error(
        'MINIO_BUCKET_AVATARS is not defined in the environment variables',
      );
    }
    const contentType = file.mimetype;
    const ext = contentType.split('/')[1];
    const key = `${userId}/${randomUUID()}.${ext}`;
    const buffer = file.buffer;

    // 1. remember the old key before the DB pointer is overwritten
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { coverPhoto: true },
    });

    // 2. upload the new file
    await this.storageService.uploadFile(bucketName, key, buffer, contentType);

    // 3. point the DB at the new key
    await this.prisma.user.update({
      where: { id: userId },
      data: { coverPhoto: key },
      select: {
        coverPhoto: true,
      },
    });

    // 4. delete the previous file (never fail the request for this)
    if (current?.coverPhoto) {
      await this.storageService
        .delete(bucketName, current.coverPhoto)
        .catch(() => undefined);
    }

    const cover = this.storageService.getPublicUrl(bucketName, key);
    return cover;
  }
}
