import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { StorageService } from '../storage/storage.service';
import { NotificationType } from '../generated/prisma/enums';
import { SendMessageDto } from './dto/send-message.dto';

type PublicProfile = {
  id: string;
  firstName: string;
  lastName: string;
  profilePhoto: string | null;
};

@Injectable()
export class ConversationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    private readonly storageService: StorageService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Makes sure the logged-in user is a participant of this conversation.
   * Returns 404 (not 403) if not, so we don't reveal that a conversation exists.
   */
  private async getMyParticipant(conversationId: string, userId: string) {
    const participant =
      await this.prisma.conversationParticipant.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
      });

    if (!participant) {
      throw new NotFoundException('Conversation not found');
    }
    return participant;
  }

  /** Turns the stored MinIO avatar key into a public URL (same as posts/comments). */
  private hydrateProfile(user: PublicProfile) {
    const bucket = this.configService.get<string>('MINIO_BUCKET_AVATARS')!;
    return {
      ...user,
      profilePhoto: user.profilePhoto
        ? this.storageService.getPublicUrl(bucket, user.profilePhoto)
        : null,
    };
  }

  /**
   * Finds an existing 1-on-1 conversation between two users, or creates one.
   *
   * Rules:
   * - Cannot chat with yourself.
   * - Target user must exist.
   * - Must be ACCEPTED friends (friends-only chat).
   * - A conversation always has exactly 2 distinct participants.
   */
  async findOrCreateConversation(me: string, targetId: string) {
    if (me === targetId) {
      throw new BadRequestException('Cannot start a conversation with yourself');
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, firstName: true, lastName: true, profilePhoto: true },
    });
    if (!targetUser) {
      throw new NotFoundException('User not found');
    }

    // Friends-only: look for an ACCEPTED friendship in either direction.
    const friendship = await this.prisma.friendship.findFirst({
      where: {
        status: 'ACCEPTED',
        OR: [
          { senderId: me, receiverId: targetId },
          { senderId: targetId, receiverId: me },
        ],
      },
      select: { id: true },
    });
    if (!friendship) {
      throw new ForbiddenException('You must be friends to start a conversation');
    }

    // Look for a conversation where BOTH users are participants.
    const existing = await this.prisma.conversation.findFirst({
      where: {
        AND: [
          { participants: { some: { userId: me } } },
          { participants: { some: { userId: targetId } } },
        ],
      },
      select: { id: true, createdAt: true, lastMessageAt: true },
    });

    // Reuse it if found, otherwise create a new conversation with 2 participants.
    const conversation =
      existing ??
      (await this.prisma.conversation.create({
        data: {
          participants: { create: [{ userId: me }, { userId: targetId }] },
        },
        select: { id: true, createdAt: true, lastMessageAt: true },
      }));

    return {
      id: conversation.id,
      createdAt: conversation.createdAt,
      lastMessageAt: conversation.lastMessageAt,
      otherUser: this.hydrateProfile(targetUser),
    };
  }

  /**
   * Returns the current user's chat list.
   * Sorted by lastMessageAt desc (chats with no messages last).
   * `unreadCount` = messages from the other user after my `lastReadAt`.
   */
  async getConversations(me: string) {
    const myParticipants = await this.prisma.conversationParticipant.findMany({
      where: { userId: me },
      include: {
        conversation: {
          include: {
            // Only the latest message for the chat preview.
            messages: { orderBy: { createdAt: 'desc' }, take: 1 },
            // Only the other participant's profile.
            participants: {
              where: { userId: { not: me } },
              include: {
                user: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    profilePhoto: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const items = await Promise.all(
      myParticipants.map(async (participant) => {
        const conversation = participant.conversation;
        const otherUser = conversation.participants[0]?.user;

        // Count messages sent by the other user that I haven't read yet.
        // If lastReadAt is null, all messages from the other user are unread.
        const unreadCount = await this.prisma.message.count({
          where: {
            conversationId: conversation.id,
            senderId: { not: me },
            ...(participant.lastReadAt
              ? { createdAt: { gt: participant.lastReadAt } }
              : {}),
          },
        });

        return {
          id: conversation.id,
          createdAt: conversation.createdAt,
          lastMessageAt: conversation.lastMessageAt,
          otherUser: otherUser ? this.hydrateProfile(otherUser) : null,
          lastMessage: conversation.messages[0] ?? null,
          unreadCount,
        };
      }),
    );

    // Newest activity first; conversations without messages go at the end.
    items.sort((a, b) => {
      const lastA = a.lastMessageAt?.getTime() ?? 0;
      const lastB = b.lastMessageAt?.getTime() ?? 0;
      if (lastB !== lastA) return lastB - lastA;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    return items;
  }

  /**
   * Sends a message inside a conversation.
   * Updates Conversation.lastMessageAt in the same transaction for correct chat sorting.
   * Notifies the other participant with NEW_MESSAGE (target = message.id).
   */
  async sendMessage(conversationId: string, me: string, dto: SendMessageDto) {
    // Only participants can send messages.
    await this.getMyParticipant(conversationId, me);

    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId,
          senderId: me,
          content: dto.content,
        },
      });

      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: created.createdAt },
      });

      return created;
    });

    // Notify the other participant (the only participant whose userId is not me).
    const other = await this.prisma.conversationParticipant.findFirst({
      where: { conversationId, userId: { not: me } },
      select: { userId: true },
    });
    if (other) {
      await this.notificationService.notifyUser(
        other.userId,
        NotificationType.NEW_MESSAGE,
        message.id,
      );
    }

    return message;
  }

  /**
   * Returns message history for a conversation, newest page first but in chronological order.
   * Cursor pagination: pass `cursor` = id of the oldest message from the previous page.
   */
  async getMessages(conversationId: string, me: string, take = 50, cursor?: string) {
    await this.getMyParticipant(conversationId, me);

    // Fetch one extra message so we know whether there is another page.
    const rows = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > take;
    const items = (hasMore ? rows.slice(0, take) : rows).reverse();
    return { items, hasMore };
  }

  /** Marks the conversation as read for the current user only. */
  async markAsRead(conversationId: string, me: string) {
    await this.getMyParticipant(conversationId, me);

    const updated = await this.prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId: me } },
      data: { lastReadAt: new Date() },
    });

    return { lastReadAt: updated.lastReadAt };
  }
}
