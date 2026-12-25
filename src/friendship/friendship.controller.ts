import { Controller, Param, UseGuards, Req, Post, Body, Get, Delete } from '@nestjs/common';
import { FriendshipService } from './friendship.service';
import { SessionGuard } from '../common/guards/session/session.guard';
import type { AuthedRequest } from '../common/guards/session/session.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe-';
import { RespondFriendshipDtoSchema } from './dto/respond-friendship.dto';
import type { RespondFriendshipDto } from './dto/respond-friendship.dto';

@Controller('friendships')
export class FriendshipController {
  constructor(private readonly friendshipService: FriendshipService) {}

  /**
   * Sends a friend request to another user.
   * The sender comes from the authenticated session (`req.user!.id`).
   */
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
  @UseGuards(SessionGuard)
  @Get('requests')
  getIncomingRequests(@Req() req: AuthedRequest) {
    return this.friendshipService.getIncomingRequests(req.user!.id);
  }

  /** Lists ACCEPTED friends of the current user. */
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
  @UseGuards(SessionGuard)
  @Delete(':id')
  deleteFriendship(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.friendshipService.deleteFriendship(id, req.user!.id);
  }
}
