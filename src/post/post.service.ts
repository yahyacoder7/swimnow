import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
@Injectable()
export class PostService {
  constructor(private prisma: PrismaService) {}

  async createPost(dto: CreatePostDto, userId: string) {
    const post = await this.prisma.post.create({
      data: { ...dto, userId: userId },
    });
    return post;
  }

  async updatePost(id: string, dto: UpdatePostDto , userId: string) {
const post = await this.prisma.post.findUnique({
      where: { id },
      select: {
        userId: true,
      },
    });

    if(!post){
      throw new NotFoundException(`Post not found`);
    }
    if(post.userId !== userId){
      throw new ForbiddenException(`You are not authorized to update this post`);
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
    });
    return post;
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
      throw new ForbiddenException(`You are not authorized to delete this post`);
    }

    return this.prisma.post.delete({
      where: { id },
    });
  }
}
