import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationType } from '../generated/prisma/enums';

@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  async notifyUser(receiverId: string, type: NotificationType, targetId: string) {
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

    return this.prisma.notification.create({
      data: {
        userId: receiverId,
        type,
        ...target,
      },
    });
  }

  async getUserNotifications(userId: string, limit = 50) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async getUnreadCount(userId: string) {
    const count = await this.prisma.notification.count({
      where: { userId, isRead: false },
    });
    return { count };
  }

  async markAsRead(userId: string, id: string) {
    return this.prisma.notification.update({
      where: { id, userId },
      data: { isRead: true },
    });
  }

  async markAllAsRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { count: result.count };
  }

  async deleteNotification(userId: string, id: string) {
    await this.prisma.notification.delete({
      where: { id, userId },
    });
    return { deleted: true };
  }
}
