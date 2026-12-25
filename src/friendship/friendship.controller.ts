import { Controller, Param, UseGuards, Req, Post, Body, Get, Delete } from '@nestjs/common';
import { FriendshipService } from './friendship.service';
import { SessionGuard } from '../common/guards/session/session.guard';
import type { AuthedRequest } from '../common/guards/session/session.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe-';
import { RespondFriendshipDtoSchema } from './dto/respond-friendship.dto';
import type { RespondFriendshipDto } from './dto/respond-friendship.dto';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  ApiCommonErrors,
  ApiJsonBody,
  ApiJsonResponse,
  ResponseSchemas,
} from '../docs/api-schemas';

@ApiTags('Friendship')
@Controller('friendships')
export class FriendshipController {
  constructor(private readonly friendshipService: FriendshipService) {}

  /**
   * Sends a friend request to another user.
   * The sender comes from the authenticated session (`req.user!.id`).
   */
  @ApiOperation({
    summary: 'Send a friend request',
    description:
      'Sends a PENDING friend request to `receiverId` (sender comes from the authenticated session). Reuses an existing REJECTED row by flipping it to PENDING and swapping sender/receiver. Emits a FRIEND_REQUEST notification to the receiver. Returns the raw friendship row without hydrated user objects.',
  })
  @ApiParam({
    name: 'receiverId',
    description: 'ID of the user to send the request to',
    schema: { type: 'string' },
  })
  @ApiJsonResponse(
    201,
    ResponseSchemas.FriendshipBase,
    'Friend request created (status: PENDING)',
  )
  @ApiCommonErrors([400, 401, 404, 409])
  @UseGuards(SessionGuard)
  @Post('requests/:receiverId')
  sendFriendshipRequest(
    @Param('receiverId') receiverId: string,
    @Req() req: AuthedRequest,
  ) {
    return this.friendshipService.sendFriendshipRequest(
      req.user!.id,
      receiverId,
    );
  }

  /** Lists incoming PENDING friend requests (sent to the current user). */
  @ApiOperation({
    summary: 'List incoming friend requests',
    description:
      'Lists incoming PENDING requests addressed to the current user, each with a hydrated `sender` profile (id, firstName, lastName, profilePhoto). Sorted by createdAt descending.',
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.IncomingFriendRequest,
    'Incoming pending friend requests',
    true,
  )
  @ApiCommonErrors([401])
  @UseGuards(SessionGuard)
  @Get('requests')
  getIncomingRequests(@Req() req: AuthedRequest) {
    return this.friendshipService.getIncomingRequests(req.user!.id);
  }

  /** Lists ACCEPTED friends of the current user. */
  @ApiOperation({
    summary: 'List accepted friends',
    description:
      'Lists ACCEPTED friendships of the current user with `otherUser` hydrated (including profilePhoto URL). Sorted by updatedAt descending.',
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.FriendItem,
    'Accepted friends of the current user',
    true,
  )
  @ApiCommonErrors([401])
  @UseGuards(SessionGuard)
  @Get()
  getFriends(@Req() req: AuthedRequest) {
    return this.friendshipService.getFriends(req.user!.id);
  }

  /**
   * Responds to a pending friend request.
   * Body: { action: 'ACCEPT' | 'REJECT' }
   * Only the receiver of the request can respond.
   */
  @ApiOperation({
    summary: 'Respond to a friend request',
    description:
      'Only the friendship `receiverId` may respond, and only PENDING friendships can be answered. ACCEPT sets status to ACCEPTED and emits a FRIEND_ACCEPTED notification to the original sender; REJECT sets status to REJECTED with no notification. Returns the raw friendship row without hydrated user objects.',
  })
  @ApiParam({
    name: 'id',
    description: 'Friendship ID',
    schema: { type: 'string' },
  })
  @ApiJsonBody(RespondFriendshipDtoSchema, 'Action: ACCEPT or REJECT')
  @ApiJsonResponse(201, ResponseSchemas.FriendshipBase, 'Updated friendship')
  @ApiCommonErrors([400, 401, 403, 404, 409])
  @UseGuards(SessionGuard)
  @Post(':id/respond')
  respondToRequest(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(RespondFriendshipDtoSchema))
    dto: RespondFriendshipDto,
    @Req() req: AuthedRequest,
  ) {
    return this.friendshipService.respondToRequest(
      id,
      req.user!.id,
      dto.action,
    );
  }

  /** Deletes a friendship (unfriend or cancel a pending request). */
  @ApiOperation({
    summary: 'Delete a friendship',
    description:
      'Unfriends an ACCEPTED friendship, or cancels/declines a PENDING request. Only a participant of the friendship may delete it.',
  })
  @ApiParam({
    name: 'id',
    description: 'Friendship ID',
    schema: { type: 'string' },
  })
  @ApiJsonResponse(200, ResponseSchemas.Deleted, 'Friendship deleted')
  @ApiCommonErrors([401, 403, 404])
  @UseGuards(SessionGuard)
  @Delete(':id')
  deleteFriendship(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.friendshipService.deleteFriendship(id, req.user!.id);
  }
}
