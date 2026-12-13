import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ConfigService } from '@nestjs/config';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
@Injectable()
export class PostService {
  constructor(
    private prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly configService: ConfigService,
  ) {}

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

    const avatarsBucket = this.configService.get<string>('MINIO_BUCKET_AVATARS')!;
    const mediaBucket = this.configService.get<string>('MINIO_BUCKET_MEDIA')!;

    return {
      ...post,
      user: {
        ...post.user,
        profilePhoto: post.user.profilePhoto
          ? this.storageService.getPublicUrl(avatarsBucket, post.user.profilePhoto)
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

    const avatarsBucket = this.configService.get<string>('MINIO_BUCKET_AVATARS')!;
    const mediaBucket = this.configService.get<string>('MINIO_BUCKET_MEDIA')!;

    return posts.map((post) => ({
      ...post,
      user: {
        ...post.user,
        profilePhoto: post.user.profilePhoto
          ? this.storageService.getPublicUrl(avatarsBucket, post.user.profilePhoto)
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
      throw new ForbiddenException(`You are not authorized to delete this post`);
    }

    return this.prisma.post.delete({
      where: { id },
    });
  }
}
