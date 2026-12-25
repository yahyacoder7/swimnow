import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { NotificationType } from '../generated/prisma/enums';

@Injectable()
export class FriendshipService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  /**
   * Sends a friend request from `senderId` to `receiverId`.
   *
   * Why this is more than a simple create:
   * - The DB has a unique pair index using LEAST/GREATEST(sender_id, receiver_id),
   *   so A->B and B->A are the same pair. Prisma can't upsert by that raw SQL index.
   * - We first look up the existing row in either direction, then decide by status.
   *
   * Status rules:
   * - no row          -> create PENDING request
   * - PENDING         -> 409 (already pending / reverse pending)
   * - ACCEPTED        -> 409 (already friends)
   * - REJECTED        -> reuse the SAME row (update to PENDING and set new sender/receiver)
   */
  async sendFriendshipRequest(senderId: string, receiverId: string) {
    // A user cannot send a friend request to themselves.
    if (senderId === receiverId) {
      throw new BadRequestException(
        'Cannot send friendship request to yourself',
      );
    }

    // "me" is the authenticated sender; "target" is the user receiving the request.
    const me = senderId;
    const target = receiverId;

    // Make sure the target user exists before creating a friendship row.
    const targetUser = await this.prismaService.user.findUnique({
      where: { id: target },
      select: { id: true },
    });
    if (!targetUser) {
      throw new NotFoundException('User not found');
    }

    // Find an existing friendship row for this pair in either direction.
    // We use findFirst because Prisma does not know the LEAST/GREATEST unique index.
    const existing = await this.prismaService.friendship.findFirst({
      where: {
        OR: [
          { senderId: me, receiverId: target }, // I already sent to them
          { senderId: target, receiverId: me }, // they already sent to me
        ],
      },
    });

    // If a row exists, handle it based on current status.
    if (existing) {
      if (existing.status === 'ACCEPTED') {
        throw new ConflictException('Already friends');
      }
      if (existing.status === 'PENDING') {
        throw new ConflictException(
          existing.senderId === me
            ? 'Friend request already pending'
            : 'This user already sent you a friend request',
        );
      }
    }

    let friendshipReq;
    if (existing?.status === 'REJECTED') {
      // Reuse the existing row instead of inserting a new one.
      // Inserting a second row for the same pair would fail because of friendships_unique_pair.
      friendshipReq = await this.prismaService.friendship.update({
        where: { id: existing.id },
        data: {
          senderId: me,
          receiverId: target,
          status: 'PENDING',
        },
      });
    } else {
      // No row exists for this pair, so create a new PENDING request.
      friendshipReq = await this.prismaService.friendship.create({
        data: {
          senderId: me,
          receiverId: target,
          status: 'PENDING',
        },
      });
    }

    // Notify the receiver (target user). The targetId is the friendship row ID.
    await this.notificationService.notifyUser(
      target,
      NotificationType.FRIEND_REQUEST,
      friendshipReq.id,
    );

    return friendshipReq;
  }
}
