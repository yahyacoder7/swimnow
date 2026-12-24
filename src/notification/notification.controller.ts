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

@Controller('notification')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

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

  @UseGuards(SessionGuard)
  @Get('unread-count')
  async getUnreadCount(@Req() req: AuthedRequest) {
    return await this.notificationService.getUnreadCount(req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Patch('read-all')
  async markAllAsRead(@Req() req: AuthedRequest) {
    return await this.notificationService.markAllAsRead(req.user!.id);
  }

  @UseGuards(SessionGuard)
  @Patch(':id/read')
  async markAsRead(@Param('id') id: string, @Req() req: AuthedRequest) {
    return await this.notificationService.markAsRead(req.user!.id, id);
  }

  @UseGuards(SessionGuard)
  @Delete(':id')
  async deleteNotification(
    @Param('id') id: string,
    @Req() req: AuthedRequest,
  ) {
    return await this.notificationService.deleteNotification(req.user!.id, id);
  }
}
