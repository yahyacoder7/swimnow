import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';

@Injectable()
export class CommentService {
  constructor(private prisma: PrismaService) {}

  async createComment(postId: string, userId: string, dto: CreateCommentDto) {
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
    return comment;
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
    return comments;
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
