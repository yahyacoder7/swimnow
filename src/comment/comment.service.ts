import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ConfigService } from '@nestjs/config';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { CreateReactionDto } from './dto/reaction.dto';
import { NotificationService } from '../notification/notification.service';
import { NotificationType } from '../generated/prisma/enums';

@Injectable()
export class CommentService {
  constructor(
    private prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly configService: ConfigService,
    private readonly notificationService: NotificationService,
  ) {}

  async createComment(postId: string, userId: string, dto: CreateCommentDto) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, userId: true },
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

    if (post.userId !== userId) {
      await this.notificationService.notifyUser(
        post.userId,
        NotificationType.POST_COMMENT,
        post.id,
      );
    }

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

  async addReaction(commentId: string, dto: CreateReactionDto, userId: string) {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { id: true, userId: true },
    });

    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    const reaction = dto.reaction;
    const type =
      reaction === 'LIKE'
        ? NotificationType.COMMENT_LIKE
        : NotificationType.COMMENT_DISLIKE;

    const existingReaction = await this.prisma.commentReaction.findUnique({
      where: { commentId_userId: { commentId, userId } },
    });

    // If there is no existing reaction, create a new one
    if (!existingReaction) {
      await this.prisma.commentReaction.create({
        data: { commentId, userId, reaction },
      });
      if (comment.userId !== userId) {
        await this.notificationService.notifyUser(
          comment.userId,
          type,
          comment.id,
        );
      }
      // If there is an existing reaction, update it to the new reaction
    } else {
      // If the existing reaction is the same as the new one, remove it (toggle off)
      if (existingReaction.reaction === reaction) {
        await this.prisma.commentReaction.delete({
          where: { commentId_userId: { commentId, userId } },
        });
      }
      // If the existing reaction is different, update it to the new reaction
      else {
        await this.prisma.commentReaction.update({
          where: { commentId_userId: { commentId, userId } },
          data: { reaction },
        });
        if (comment.userId !== userId) {
          await this.notificationService.notifyUser(
            comment.userId,
            type,
            comment.id,
          );
        }
      }
    }

    const counts = await this.prisma.commentReaction.groupBy({
      by: ['reaction'],
      where: { commentId },
      _count: { reaction: true },
    });

    // count the number of likes and dislikes for the comment
    const likeCount =
      counts.find((c) => c.reaction === 'LIKE')?._count.reaction ?? 0;

    const dislikeCount =
      counts.find((c) => c.reaction === 'DISLIKE')?._count.reaction ?? 0;

    const result = {
      reaction: existingReaction?.reaction === reaction ? null : reaction,
      likeCount,
      dislikeCount,
    };
    return result;
  }
}
