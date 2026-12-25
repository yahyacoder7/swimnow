import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationType } from '../generated/prisma/enums';

@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Creates a notification row for one recipient.
   *
   * @param receiverId - Recipient user ID (`users.id`) who will see the notification.
   * @param type - Notification kind. This decides which FK column stores `targetId`.
   * @param targetId - ID of the related object:
   * - FRIEND_REQUEST / FRIEND_ACCEPTED -> friendshipId
   * - NEW_MESSAGE -> messageId
   * - POST_LIKE / POST_DISLIKE / POST_COMMENT -> postId
   * - COMMENT_LIKE / COMMENT_DISLIKE -> commentId
   */
  async notifyUser(
    receiverId: string,
    type: NotificationType,
    targetId: string,
  ) {
    // Pick the single FK column that matches the notification type.
    // Example: POST_LIKE -> { postId: targetId } (all other FK columns remain null).
    const target = {
      FRIEND_REQUEST: { friendshipId: targetId },
      FRIEND_ACCEPTED: { friendshipId: targetId },
      NEW_MESSAGE: { messageId: targetId },
      POST_LIKE: { postId: targetId },
      POST_DISLIKE: { postId: targetId },
      POST_COMMENT: { postId: targetId },
      COMMENT_LIKE: { commentId: targetId },
      COMMENT_DISLIKE: { commentId: targetId },
    }[type];

    // `userId` is the DB/Prisma field name for the recipient.
    return this.prisma.notification.create({
      data: {
        userId: receiverId,
        type,
        ...target,
      },
    });
  }

  /** Returns the current user's notifications, newest first. */
  async getUserNotifications(userId: string, limit = 50) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  /** Returns how many unread notifications the current user has (used by the UI badge). */
  async getUnreadCount(userId: string) {
    const count = await this.prisma.notification.count({
      where: { userId, isRead: false },
    });
    return { count };
  }

  /** Marks one notification as read, but only if it belongs to the current user. */
  async markAsRead(userId: string, id: string) {
    return this.prisma.notification.update({
      where: { id, userId },
      data: { isRead: true },
    });
  }

  /** Marks all unread notifications for the current user as read. */
  async markAllAsRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { count: result.count };
  }

  /** Deletes one notification, but only if it belongs to the current user. */
  async deleteNotification(userId: string, id: string) {
    await this.prisma.notification.delete({
      where: { id, userId },
    });
    return { deleted: true };
  }
}
