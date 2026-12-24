import { Controller, UseGuards, Req } from '@nestjs/common';
import { PostService } from './post.service';
import {
  Post,
  Patch,
  Param,
  Get,
  Body,
  Delete,
  UseInterceptors,
  UploadedFiles,
} from '@nestjs/common';
import type { CreatePostDto } from './dto/create-post.dto';
import { CreatePostDtoSchema } from './dto/create-post.dto';
import { UpdatePostDtoSchema } from './dto/update-post.dto';
import type { UpdatePostDto } from './dto/update-post.dto';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe-';
import { SessionGuard } from '../common/guards/session/session.guard';
import type { AuthedRequest } from '../common/guards/session/session.guard';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { imageUploadOptions } from '../common/uploads/upload-image.options';
import { CreateReactionDtoSchema } from './dto/reaction.dto';
import type { CreateReactionDto } from './dto/reaction.dto';
@Controller('post')
export class PostController {
  constructor(private readonly postService: PostService) {}
  @UseGuards(SessionGuard)
  @Post()
  async createPost(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(CreatePostDtoSchema)) dto: CreatePostDto,
  ) {
    const userId = req.user?.id;
    return await this.postService.createPost(dto, userId!);
  }

  @UseGuards(SessionGuard)
  @Patch(':id')
  async updatePost(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdatePostDtoSchema)) dto: UpdatePostDto,
    @Req() req: AuthedRequest,
  ) {
    const userId = req.user?.id;
    return await this.postService.updatePost(id, dto, userId!);
  }
  @UseGuards(SessionGuard)
  @Get()
  async getFeed() {
    return await this.postService.getFeed();
  }

  @UseGuards(SessionGuard)
  @Get(':id')
  async getPostById(@Param('id') id: string) {
    return await this.postService.getPostById(id);
  }

  @UseGuards(SessionGuard)
  @Delete(':id')
  async deletePost(@Param('id') id: string, @Req() req: AuthedRequest) {
    const userId = req.user?.id;
    return await this.postService.deletePost(id, userId!);
  }

  @UseGuards(SessionGuard)
  @Post(':id/images')
  @UseInterceptors(
    FileFieldsInterceptor(
      [{ name: 'images', maxCount: 10 }],
      imageUploadOptions,
    ),
  )
  async addImages(
    @Param('id') id: string,
    @UploadedFiles() files: { images?: Express.Multer.File[] },
    @Req() req: AuthedRequest,
  ) {
    const userId = req.user?.id;
    return await this.postService.addImages(id, userId!, files.images || []);
  }

  @UseGuards(SessionGuard)
  @Delete(':id/images/:imageId')
  async deleteImage(
    @Param('id') id: string,
    @Param('imageId') imageId: string,
    @Req() req: AuthedRequest,
  ) {
    const userId = req.user?.id;
    return await this.postService.deleteImage(id, imageId, userId!);
  }

  @UseGuards(SessionGuard)
  @Post(':id/reactions')
  async addReaction(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(CreateReactionDtoSchema)) dto: CreateReactionDto ,
    @Req() req: AuthedRequest,
  ) {
    const userId = req.user?.id;
    return await this.postService.addReaction(id, dto, userId!);
  }
}
