import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ConfigService } from '@nestjs/config';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { CreateReactionDto } from './dto/reaction.dto';
import { NotificationService } from '../notification/notification.service';
import { NotificationType } from '../generated/prisma/enums';

@Injectable()
export class PostService {
  constructor(
    private prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly configService: ConfigService,
    private readonly notificationService: NotificationService,
  ) {}

  async createPost(dto: CreatePostDto, userId: string) {
    const post = await this.prisma.post.create({
      data: { ...dto, userId: userId },
    });
    return post;
  }

  async updatePost(id: string, dto: UpdatePostDto, userId: string) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      select: {
        userId: true,
      },
    });

    if (!post) {
      throw new NotFoundException(`Post not found`);
    }
    if (post.userId !== userId) {
      throw new ForbiddenException(
        `You are not authorized to update this post`,
      );
    }

    const userPost = await this.prisma.post.update({
      where: { id },
      data: dto,
    });
    return userPost;
  }

  async getPostById(id: string) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profilePhoto: true,
          },
        },
        media: {
          orderBy: { position: 'asc' },
          select: { id: true, key: true, position: true },
        },
        _count: {
          select: { comments: true, reactions: true },
        },
      },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    const avatarsBucket = this.configService.get<string>(
      'MINIO_BUCKET_AVATARS',
    )!;
    const mediaBucket = this.configService.get<string>('MINIO_BUCKET_MEDIA')!;

    return {
      ...post,
      user: {
        ...post.user,
        profilePhoto: post.user.profilePhoto
          ? this.storageService.getPublicUrl(
              avatarsBucket,
              post.user.profilePhoto,
            )
          : null,
      },
      media: post.media.map((item) => ({
        id: item.id,
        position: item.position,
        url: this.storageService.getPublicUrl(mediaBucket, item.key),
      })),
    };
  }

  async getFeed() {
    const posts = await this.prisma.post.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profilePhoto: true,
          },
        },
        media: {
          orderBy: { position: 'asc' },
          select: { id: true, key: true, position: true },
        },
        _count: {
          select: { comments: true, reactions: true },
        },
      },
    });

    const avatarsBucket = this.configService.get<string>(
      'MINIO_BUCKET_AVATARS',
    )!;
    const mediaBucket = this.configService.get<string>('MINIO_BUCKET_MEDIA')!;

    return posts.map((post) => ({
      ...post,
      user: {
        ...post.user,
        profilePhoto: post.user.profilePhoto
          ? this.storageService.getPublicUrl(
              avatarsBucket,
              post.user.profilePhoto,
            )
          : null,
      },
      media: post.media.map((item) => ({
        id: item.id,
        position: item.position,
        url: this.storageService.getPublicUrl(mediaBucket, item.key),
      })),
    }));
  }

  async deletePost(id: string, userId: string) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      select: {
        userId: true,
      },
    });

    if (!post) {
      throw new NotFoundException(`Post not found`);
    }
    if (post.userId !== userId) {
      throw new ForbiddenException(
        `You are not authorized to delete this post`,
      );
    }

    // Get media keys before deleting the post (cascade deletes PostMedia)
    const media = await this.prisma.postMedia.findMany({
      where: { postId: id },
      select: { key: true },
    });

    await this.prisma.post.delete({
      where: { id },
    });

    // Delete files from MinIO (best-effort)
    const bucket = this.configService.get<string>('MINIO_BUCKET_MEDIA')!;
    for (const m of media) {
      await this.storageService.delete(bucket, m.key).catch(() => undefined);
    }

    return { deleted: true };
  }

  async addImages(
    postId: string,
    userId: string,
    files: Express.Multer.File[],
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('No images provided');
    }

    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { userId: true },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }
    if (post.userId !== userId) {
      throw new ForbiddenException('You can only add images to your own posts');
    }

    const bucket = this.configService.get<string>('MINIO_BUCKET_MEDIA')!;
    const existingCount = await this.prisma.postMedia.count({
      where: { postId },
    });

    const created = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const ext = file.mimetype.split('/')[1];
      const position = existingCount + i;
      const key = `posts/${postId}/${position}.${ext}`;

      await this.storageService.uploadFile(
        bucket,
        key,
        file.buffer,
        file.mimetype,
      );

      const media = await this.prisma.postMedia.create({
        data: { postId, key, position },
      });
      created.push({
        id: media.id,
        position: media.position,
        url: this.storageService.getPublicUrl(bucket, media.key),
      });
    }
    return created;
  }

  async deleteImage(postId: string, imageId: string, userId: string) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { userId: true },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }
    if (post.userId !== userId) {
      throw new ForbiddenException(
        'You can only delete images from your own posts',
      );
    }

    const media = await this.prisma.postMedia.findUnique({
      where: { id: imageId },
      select: { postId: true, key: true },
    });

    if (!media || media.postId !== postId) {
      throw new NotFoundException('Image not found on this post');
    }

    const bucket = this.configService.get<string>('MINIO_BUCKET_MEDIA')!;
    await this.storageService.delete(bucket, media.key).catch(() => undefined);
    await this.prisma.postMedia.delete({ where: { id: imageId } });

    return { deleted: true };
  }

  async addReaction(postId: string, dto: CreateReactionDto, userId: string) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, userId: true },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    const reaction = dto.reaction;
    const type =
      reaction === 'LIKE'
        ? NotificationType.POST_LIKE
        : NotificationType.POST_DISLIKE;

    if (reaction !== 'LIKE' && reaction !== 'DISLIKE') {
      throw new BadRequestException('Invalid reaction type');
    }

    const existingReaction = await this.prisma.postReaction.findUnique({
      where: { postId_userId: { postId, userId } },
    });
    // If there is no existing reaction, create a new one
    if (!existingReaction) {
      await this.prisma.postReaction.create({
        data: { postId, userId, reaction },
      });
      if (post.userId !== userId) {
        await this.notificationService.notifyUser(post.userId, type, post.id);
      }

      // If there is an existing reaction, update it to the new reaction
    } else {
      // If the existing reaction is the same as the new one, remove it (toggle off)
      if (existingReaction.reaction === reaction) {
        await this.prisma.postReaction.delete({
          where: { postId_userId: { postId, userId } },
        });
      }
      // If the existing reaction is different, update it to the new reaction
      else {
        await this.prisma.postReaction.update({
          where: { postId_userId: { postId, userId } },
          data: { reaction },
        });

       if (post.userId !== userId) {
        await this.notificationService.notifyUser(post.userId, type, post.id);
      }
      }
    }

    const counts = await this.prisma.postReaction.groupBy({
      by: ['reaction'],
      where: { postId },
      _count: { reaction: true },
    });

    //  count the number of likes and dislikes for the post
    const likeCount =
      counts.find((c) => c.reaction === 'LIKE')?._count.reaction || 0;

    const dislikeCount =
      counts.find((c) => c.reaction === 'DISLIKE')?._count.reaction || 0;

    const result = {
      reaction: existingReaction?.reaction === reaction ? null : reaction,
      likeCount,
      dislikeCount,
    };
    return result;
  }
}
