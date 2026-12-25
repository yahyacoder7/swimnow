import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ConversationService } from './conversation.service';
import { SessionGuard } from '../common/guards/session/session.guard';
import type { AuthedRequest } from '../common/guards/session/session.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe-';
import {
  SendMessageDtoSchema,
  type SendMessageDto,
} from './dto/send-message.dto';
import {
  GetMessagesQuerySchema,
  type GetMessagesQueryDto,
} from './dto/get-messages-query.dto';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ApiCommonErrors,
  ApiJsonBody,
  ApiJsonResponse,
  ResponseSchemas,
} from '../docs/api-schemas';

@ApiTags('Conversation')
@Controller('conversations')
export class ConversationController {
  constructor(private readonly conversationService: ConversationService) {}

  /** Finds or creates the 1-on-1 conversation with `:userId` (friends only). */
  @ApiOperation({
    summary: 'Find or create a 1-on-1 conversation',
    description:
      'FRIENDS-ONLY: requires an ACCEPTED friendship with `userId` in either direction (otherwise 403). Self-chat is rejected (400). Idempotent find-or-create — repeated calls return the same conversation with a hydrated `otherUser` profile.',
  })
  @ApiParam({
    name: 'userId',
    description: 'ID of the friend to open a conversation with',
    schema: { type: 'string' },
  })
  @ApiJsonResponse(
    201,
    ResponseSchemas.ConversationCreated,
    'Existing or newly created conversation',
  )
  @ApiCommonErrors([400, 401, 403, 404])
  @UseGuards(SessionGuard)
  @Post(':userId')
  findOrCreateConversation(
    @Param('userId') userId: string,
    @Req() req: AuthedRequest,
  ) {
    return this.conversationService.findOrCreateConversation(
      req.user!.id,
      userId,
    );
  }

  /** Lists the current user's conversations, newest activity first. */
  @ApiOperation({
    summary: 'List conversations',
    description:
      'Lists the current user\'s conversations sorted by lastMessageAt descending (nulls last). `unreadCount` is the number of messages from the other participant after my `lastReadAt`. `otherUser` and `lastMessage` may be null.',
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.ConversationSummary,
    'Conversation summaries, newest activity first',
    true,
  )
  @ApiCommonErrors([401])
  @UseGuards(SessionGuard)
  @Get()
  getConversations(@Req() req: AuthedRequest) {
    return this.conversationService.getConversations(req.user!.id);
  }

  /** Sends a message in a conversation we are part of. Body: { content }. */
  @ApiOperation({
    summary: 'Send a message',
    description:
      'Sends a message in a conversation the current user participates in (non-participants get 404). `content` is trimmed and must contain at least 1 character. Updates `lastMessageAt` in the same transaction and emits a NEW_MESSAGE notification to the other participant.',
  })
  @ApiParam({
    name: 'id',
    description: 'Conversation ID',
    schema: { type: 'string' },
  })
  @ApiJsonBody(
    SendMessageDtoSchema,
    'Message content (trimmed, at least 1 character)',
  )
  @ApiJsonResponse(201, ResponseSchemas.MessageBase, 'Created message')
  @ApiCommonErrors([400, 401, 404])
  @UseGuards(SessionGuard)
  @Post(':id/messages')
  sendMessage(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(SendMessageDtoSchema))
    dto: SendMessageDto,
    @Req() req: AuthedRequest,
  ) {
    return this.conversationService.sendMessage(id, req.user!.id, dto);
  }

  /** Reads message history for a conversation we are part of. */
  @ApiOperation({
    summary: 'Get message history',
    description:
      'Returns a page of messages in chronological order along with `hasMore` for cursor pagination. Omit `cursor` for the newest page; pass the ID of the oldest message from the previous page to load older messages. Non-participants get 404.',
  })
  @ApiParam({
    name: 'id',
    description: 'Conversation ID',
    schema: { type: 'string' },
  })
  @ApiQuery({
    name: 'take',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
    description: 'Page size (1-100, default 50)',
  })
  @ApiQuery({
    name: 'cursor',
    required: false,
    schema: { type: 'string' },
    description: 'ID of the oldest message from previous page',
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.PagedMessages,
    'Paged messages in chronological order',
  )
  @ApiCommonErrors([400, 401, 404])
  @UseGuards(SessionGuard)
  @Get(':id/messages')
  getMessages(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(GetMessagesQuerySchema))
    query: GetMessagesQueryDto,
    @Req() req: AuthedRequest,
  ) {
    return this.conversationService.getMessages(
      id,
      req.user!.id,
      query.take,
      query.cursor,
    );
  }

  /** Marks the conversation as read for the current user. */
  @ApiOperation({
    summary: 'Mark conversation as read',
    description:
      'Updates `lastReadAt` for the current user in this conversation, clearing its unread count. Non-participants get 404.',
  })
  @ApiParam({
    name: 'id',
    description: 'Conversation ID',
    schema: { type: 'string' },
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.LastReadAt,
    'Updated lastReadAt timestamp',
  )
  @ApiCommonErrors([401, 404])
  @UseGuards(SessionGuard)
  @Patch(':id/read')
  markAsRead(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.conversationService.markAsRead(id, req.user!.id);
  }
}
