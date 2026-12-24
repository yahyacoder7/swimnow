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

@Controller()
export class CommentController {
  constructor(private readonly commentService: CommentService) {}

  @UseGuards(SessionGuard)
  @Post('post/:postId/comment')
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
  async getCommentsByPost(@Param('postId') postId: string) {
    return await this.commentService.getCommentsByPost(postId);
  }

  @UseGuards(SessionGuard)
  @Patch('comment/:id')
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
  async deleteComment(@Param('id') id: string, @Req() req: AuthedRequest) {
    const userId = req.user?.id;
    return await this.commentService.deleteComment(id, userId!);
  }

  @UseGuards(SessionGuard)
  @Post('comment/:id/reactions')
  async addReaction(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(CreateReactionDtoSchema)) dto: CreateReactionDto,
    @Req() req: AuthedRequest,
  ) {
    const userId = req.user?.id;
    return await this.commentService.addReaction(id, dto, userId!);
  }
}
