import { Module } from '@nestjs/common';
import { CommentService } from './comment.service';
import { CommentController } from './comment.controller';
import { AuthModule } from '../auth/auth.module';
import { SessionGuard } from '../common/guards/session/session.guard';
import { StorageModule } from '../storage/storage.module';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [AuthModule, StorageModule, NotificationModule],
  controllers: [CommentController],
  providers: [CommentService, SessionGuard],
})
export class CommentModule {}
