import {
  Controller,
  UseGuards,
  Req,
  Post,
  Patch,
  Get,
  Delete,
  Param,
  Body,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CommentService } from './comment.service';
import type { CreateCommentDto } from './dto/create-comment.dto';
import { CreateCommentDtoSchema } from './dto/create-comment.dto';
import { UpdateCommentDtoSchema } from './dto/update-comment.dto';
import type { UpdateCommentDto } from './dto/update-comment.dto';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe-';
import { SessionGuard } from '../common/guards/session/session.guard';
import type { AuthedRequest } from '../common/guards/session/session.guard';
import { CreateReactionDtoSchema } from './dto/reaction.dto';
import type { CreateReactionDto } from './dto/reaction.dto';
import {
  ApiCommonErrors,
  ApiJsonBody,
  ApiJsonResponse,
  ResponseSchemas,
} from '../docs/api-schemas';

@ApiTags('Comment')
@Controller()
export class CommentController {
  constructor(private readonly commentService: CommentService) {}

  @UseGuards(SessionGuard)
  @Post('post/:postId/comment')
  @ApiOperation({
    summary: 'Create a comment on a post',
    description:
      'Creates a new comment on the specified post for the authenticated user. Returns the created comment including the author (with hydrated avatar URL). Emits a POST_COMMENT notification to the post owner unless the commenter is the post owner.',
  })
  @ApiParam({ name: 'postId', description: 'ID of the post to comment on' })
  @ApiJsonBody(CreateCommentDtoSchema, 'Comment content payload')
  @ApiJsonResponse(
    201,
    ResponseSchemas.CommentHydrated,
    'Comment created successfully',
  )
  @ApiCommonErrors([400, 401, 404])
  async createComment(
    @Param('postId') postId: string,
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(CreateCommentDtoSchema)) dto: CreateCommentDto,
  ) {
    const userId = req.user?.id;
    return await this.commentService.createComment(postId, userId!, dto);
  }

  @UseGuards(SessionGuard)
  @Get('post/:postId/comment')
  @ApiOperation({
    summary: 'List comments for a post',
    description:
      'Returns comments for the specified post ordered by creation time ascending (oldest first). Each comment includes the author with a hydrated avatar URL. If the post does not exist, an empty array is returned.',
  })
  @ApiParam({ name: 'postId', description: 'ID of the post whose comments to fetch' })
  @ApiJsonResponse(
    200,
    ResponseSchemas.CommentHydrated,
    'Comments returned successfully',
    true,
  )
  @ApiCommonErrors([401])
  async getCommentsByPost(@Param('postId') postId: string) {
    return await this.commentService.getCommentsByPost(postId);
  }

  @UseGuards(SessionGuard)
  @Patch('comment/:id')
  @ApiOperation({
    summary: 'Update a comment',
    description:
      'Updates the content of an existing comment. Only the comment owner can update it. Returns the updated raw comment record (author user object is not included).',
  })
  @ApiParam({ name: 'id', description: 'ID of the comment to update' })
  @ApiJsonBody(UpdateCommentDtoSchema, 'Fields to update on the comment')
  @ApiJsonResponse(200, ResponseSchemas.CommentBase, 'Comment updated successfully')
  @ApiCommonErrors([400, 401, 403, 404])
  async updateComment(
    @Param('id') id: string,
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(UpdateCommentDtoSchema)) dto: UpdateCommentDto,
  ) {
    const userId = req.user?.id;
    return await this.commentService.updateComment(id, userId!, dto);
  }

  @UseGuards(SessionGuard)
  @Delete('comment/:id')
  @ApiOperation({
    summary: 'Delete a comment',
    description:
      'Deletes a comment owned by the authenticated user. Returns the deleted comment record (raw comment shape, no user object included).',
  })
  @ApiParam({ name: 'id', description: 'ID of the comment to delete' })
  @ApiJsonResponse(200, ResponseSchemas.CommentBase, 'Comment deleted successfully')
  @ApiCommonErrors([401, 403, 404])
  async deleteComment(@Param('id') id: string, @Req() req: AuthedRequest) {
    const userId = req.user?.id;
    return await this.commentService.deleteComment(id, userId!);
  }

  @UseGuards(SessionGuard)
  @Post('comment/:id/reactions')
  @ApiOperation({
    summary: 'React to a comment (toggle)',
    description:
      "Adds or updates the authenticated user's reaction on a comment. Toggle behavior: if the user has no reaction, it is created; if the same reaction is sent again, it is removed (reaction becomes null); if a different reaction is sent, it is switched. When a new LIKE or DISLIKE is created (not on self-reaction), a COMMENT_LIKE/COMMENT_DISLIKE notification is emitted to the comment owner. Returns the current user reaction state and updated like/dislike counts.",
  })
  @ApiParam({ name: 'id', description: 'ID of the comment to react to' })
  @ApiJsonBody(CreateReactionDtoSchema, 'Reaction payload (LIKE or DISLIKE)')
  @ApiJsonResponse(201, ResponseSchemas.ReactionResult, 'Reaction applied successfully')
  @ApiCommonErrors([400, 401, 404])
  async addReaction(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(CreateReactionDtoSchema)) dto: CreateReactionDto,
    @Req() req: AuthedRequest,
  ) {
    const userId = req.user?.id;
    return await this.commentService.addReaction(id, dto, userId!);
  }
}
