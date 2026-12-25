import { Controller, Param, UseGuards, Req, Post } from '@nestjs/common';
import { FriendshipService } from './friendship.service';
import { SessionGuard } from '../common/guards/session/session.guard';
import type { AuthedRequest } from '../common/guards/session/session.guard';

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
}
