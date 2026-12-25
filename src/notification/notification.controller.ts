import {
  Controller,
  UseGuards,
  Req,
  Get,
  Patch,
  Delete,
  Param,
  Query,
} from '@nestjs/common';
import { NotificationService } from './notification.service';
import { SessionGuard } from '../common/guards/session/session.guard';
import type { AuthedRequest } from '../common/guards/session/session.guard';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ApiCommonErrors,
  ApiJsonResponse,
  ResponseSchemas,
} from '../docs/api-schemas';

/**
 * Notifications have no actor/actorId field: the frontend derives display text
 * from `type` plus the single non-null target FK
 * (postId / commentId / messageId / friendshipId).
 */
@ApiTags('Notification')
@Controller('notification')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @ApiOperation({
    summary: 'List notifications for the current user',
    description:
      'Returns the current user\'s notifications sorted by createdAt descending, capped at 100 (default 50). Notifications have no actor/actorId field: derive display text from `type` plus the single non-null target FK (postId / commentId / messageId / friendshipId).',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
    description: 'Max notifications (default 50, cap 100)',
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.NotificationBase,
    'Notifications, newest first',
    true,
  )
  @ApiCommonErrors([401])
  @UseGuards(SessionGuard)
  @Get()
  async getUserNotifications(
    @Req() req: AuthedRequest,
    @Query('limit') limit?: string,
  ) {
    // Limit the number of notifications returned to 100 max
    const parsed = limit ? Number(limit) : 50;
    const take =
      Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, 100) : 50;
    return await this.notificationService.getUserNotifications(
      req.user!.id,
      take,
    );
  }

  @ApiOperation({
    summary: 'Get unread notification count',
    description:
      'Returns the number of unread notifications for the current user (use for the badge). Notifications have no actor/actorId field — derive display text from `type` plus the single non-null target FK.',
  })
  @ApiJsonResponse(200, ResponseSchemas.Count, 'Unread notification count')
  @ApiCommonErrors([401])
  @UseGuards(SessionGuard)
  @Get('unread-count')
  async getUnreadCount(@Req() req: AuthedRequest) {
    return await this.notificationService.getUnreadCount(req.user!.id);
  }

  @ApiOperation({
    summary: 'Mark all notifications as read',
    description:
      'Marks all unread notifications of the current user as read and returns how many were marked. Notifications have no actor/actorId field — derive display text from `type` plus the single non-null target FK.',
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.Count,
    'Number of notifications marked as read',
  )
  @ApiCommonErrors([401])
  @UseGuards(SessionGuard)
  @Patch('read-all')
  async markAllAsRead(@Req() req: AuthedRequest) {
    return await this.notificationService.markAllAsRead(req.user!.id);
  }

  @ApiOperation({
    summary: 'Mark one notification as read',
    description:
      'Marks the specified notification of the current user as read (`isRead: true`). Returns 404 if not found or owned by another user. Notifications have no actor/actorId field — derive display text from `type` plus the single non-null target FK.',
  })
  @ApiParam({
    name: 'id',
    description: 'Notification ID',
    schema: { type: 'string' },
  })
  @ApiJsonResponse(
    200,
    ResponseSchemas.NotificationBase,
    'Notification marked as read',
  )
  @ApiCommonErrors([401, 404])
  @UseGuards(SessionGuard)
  @Patch(':id/read')
  async markAsRead(@Param('id') id: string, @Req() req: AuthedRequest) {
    return await this.notificationService.markAsRead(req.user!.id, id);
  }

  @ApiOperation({
    summary: 'Delete a notification',
    description:
      'Deletes the specified notification of the current user. Returns 404 if not found or owned by another user. Notifications have no actor/actorId field — derive display text from `type` plus the single non-null target FK.',
  })
  @ApiParam({
    name: 'id',
    description: 'Notification ID',
    schema: { type: 'string' },
  })
  @ApiJsonResponse(200, ResponseSchemas.Deleted, 'Notification deleted')
  @ApiCommonErrors([401, 404])
  @UseGuards(SessionGuard)
  @Delete(':id')
  async deleteNotification(
    @Param('id') id: string,
    @Req() req: AuthedRequest,
  ) {
    return await this.notificationService.deleteNotification(req.user!.id, id);
  }
}
