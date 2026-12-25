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
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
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
import {
  ApiCommonErrors,
  ApiJsonBody,
  ApiJsonResponse,
  ApiUploadBody,
  ResponseSchemas,
} from '../docs/api-schemas';

@ApiTags('Post')
@Controller('post')
export class PostController {
  constructor(private readonly postService: PostService) {}
  @UseGuards(SessionGuard)
  @Post()
  @ApiOperation({
    summary: 'Create a post',
    description:
      'Creates a new post for the authenticated user. The post is created with text content only (images are added separately via POST /post/:id/images). Returns the raw post record.',
  })
  @ApiJsonBody(CreatePostDtoSchema, 'Post content payload')
  @ApiJsonResponse(201, ResponseSchemas.PostBase, 'Post created successfully')
  @ApiCommonErrors([400, 401, 409])
  async createPost(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(CreatePostDtoSchema)) dto: CreatePostDto,
  ) {
    const userId = req.user?.id;
    return await this.postService.createPost(dto, userId!);
  }

  @UseGuards(SessionGuard)
  @Patch(':id')
  @ApiOperation({
    summary: 'Update a post',
    description:
      "Updates an existing post's content. Only the post owner can update the post. At least the provided fields are applied (content must be a non-empty string when supplied).",
  })
  @ApiParam({ name: 'id', description: 'ID of the post to update' })
  @ApiJsonBody(UpdatePostDtoSchema, 'Fields to update on the post')
  @ApiJsonResponse(200, ResponseSchemas.PostBase, 'Post updated successfully')
  @ApiCommonErrors([400, 401, 403, 404])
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
  @ApiOperation({
    summary: 'Get post feed',
    description:
      'Returns the latest posts for the feed, ordered by creation time descending (newest first), limited to 20 items. Each post includes the author (with hydrated profile photo URL), media items with public URLs, and counts for comments and reactions.',
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.PostHydrated,
    'Feed posts returned successfully',
    true,
  )
  @ApiCommonErrors([401])
  async getFeed() {
    return await this.postService.getFeed();
  }

  @UseGuards(SessionGuard)
  @Get(':id')
  @ApiOperation({
    summary: 'Get a post by ID',
    description:
      'Returns a single post by its ID, including the author (with hydrated profile photo URL), media items with public URLs, and counts for comments and reactions.',
  })
  @ApiParam({ name: 'id', description: 'ID of the post to retrieve' })
  @ApiJsonResponse(200, ResponseSchemas.PostHydrated, 'Post returned successfully')
  @ApiCommonErrors([401, 404])
  async getPostById(@Param('id') id: string) {
    return await this.postService.getPostById(id);
  }

  @UseGuards(SessionGuard)
  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a post',
    description:
      'Deletes a post owned by the authenticated user. Associated media objects in MinIO are removed on a best-effort basis as part of deletion. Returns a deletion confirmation.',
  })
  @ApiParam({ name: 'id', description: 'ID of the post to delete' })
  @ApiJsonResponse(200, ResponseSchemas.Deleted, 'Post deleted successfully')
  @ApiCommonErrors([401, 403, 404])
  async deletePost(@Param('id') id: string, @Req() req: AuthedRequest) {
    const userId = req.user?.id;
    return await this.postService.deletePost(id, userId!);
  }

  @UseGuards(SessionGuard)
  @Post(':id/images')
  @ApiOperation({
    summary: 'Add images to a post',
    description:
      "Uploads one or more images and attaches them to an existing post owned by the authenticated user. Images are stored in the media bucket and the response returns hydrated media items (id, position, public URL) with the storage key omitted.",
  })
  @ApiParam({ name: 'id', description: 'ID of the post to attach images to' })
  @ApiUploadBody('images', {
    isArray: true,
    maxItems: 10,
    description: '1-10 image files (image/*, max 5 MB each)',
  })
  @ApiJsonResponse(
    201,
    ResponseSchemas.HydratedMedia,
    'Images uploaded and attached successfully',
    true,
  )
  @ApiCommonErrors([400, 401, 403, 404, 413])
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
  @ApiOperation({
    summary: 'Delete an image from a post',
    description:
      'Removes a specific image from a post owned by the authenticated user. The image record is deleted and the underlying object is removed from storage. Returns a deletion confirmation.',
  })
  @ApiParam({ name: 'id', description: 'ID of the post that owns the image' })
  @ApiParam({ name: 'imageId', description: 'ID of the image to delete' })
  @ApiJsonResponse(200, ResponseSchemas.Deleted, 'Image deleted successfully')
  @ApiCommonErrors([401, 403, 404])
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
  @ApiOperation({
    summary: 'React to a post (toggle)',
    description:
      'Adds or updates the authenticated user\'s reaction on a post. Toggle behavior: if the user has no reaction, it is created; if the same reaction is sent again, it is removed (reaction becomes null); if a different reaction is sent, it is switched. When a new LIKE or DISLIKE is created (not on self-reaction), a POST_LIKE/POST_DISLIKE notification is emitted to the post owner. Returns the current user reaction state and updated like/dislike counts.',
  })
  @ApiParam({ name: 'id', description: 'ID of the post to react to' })
  @ApiJsonBody(CreateReactionDtoSchema, 'Reaction payload (LIKE or DISLIKE)')
  @ApiJsonResponse(201, ResponseSchemas.ReactionResult, 'Reaction applied successfully')
  @ApiCommonErrors([400, 401, 404])
  async addReaction(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(CreateReactionDtoSchema)) dto: CreateReactionDto ,
    @Req() req: AuthedRequest,
  ) {
    const userId = req.user?.id;
    return await this.postService.addReaction(id, dto, userId!);
  }
}
