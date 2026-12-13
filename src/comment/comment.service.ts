import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ConfigService } from '@nestjs/config';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';

@Injectable()
export class CommentService {
  constructor(
    private prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly configService: ConfigService,
  ) {}

  async createComment(postId: string, userId: string, dto: CreateCommentDto) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { id: true },
    });
    if (!post) {
      throw new NotFoundException('Post not found');
    }

    const comment = await this.prisma.comment.create({
      data: {
        postId: postId,
        userId: userId,
        content: dto.content,
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profilePhoto: true,
          },
        },
      },
    });

    const bucket = this.configService.get<string>('MINIO_BUCKET_AVATARS')!;
    return {
      ...comment,
      user: {
        ...comment.user,
        profilePhoto: comment.user.profilePhoto
          ? this.storageService.getPublicUrl(bucket, comment.user.profilePhoto)
          : null,
      },
    };
  }

  async getCommentsByPost(postId: string) {
    const comments = await this.prisma.comment.findMany({
      where: {
        postId: postId,
      },
      orderBy: {
        createdAt: 'asc',
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profilePhoto: true,
          },
        },
      },
    });

    const bucket = this.configService.get<string>('MINIO_BUCKET_AVATARS')!;
    return comments.map((comment) => ({
      ...comment,
      user: {
        ...comment.user,
        profilePhoto: comment.user.profilePhoto
          ? this.storageService.getPublicUrl(bucket, comment.user.profilePhoto)
          : null,
      },
    }));
  }

  async updateComment(id: string, userId: string, dto: UpdateCommentDto) {
    const comment = await this.prisma.comment.findUnique({
      where: { id },
      select: {
        userId: true,
      },
    });

    if (!comment) {
      throw new NotFoundException(`Comment not found`);
    }
    if (comment.userId !== userId) {
      throw new ForbiddenException(`You are not authorized to update this comment`);
    }

    const userComment = await this.prisma.comment.update({
      where: { id },
      data: dto,
    });
    return userComment;
  }

  async deleteComment(id: string, userId: string) {
    const comment = await this.prisma.comment.findUnique({
      where: { id },
      select: {
        userId: true,
      },
    });

    if (!comment) {
      throw new NotFoundException(`Comment not found`);
    }
    if (comment.userId !== userId) {
      throw new ForbiddenException(`You are not authorized to delete this comment`);
    }

    const userComment = await this.prisma.comment.delete({
      where: { id },
    });
    return userComment;
  }
}
