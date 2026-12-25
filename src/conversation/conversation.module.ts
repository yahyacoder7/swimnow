import { Module } from '@nestjs/common';
import { ConversationService } from './conversation.service';
import { ConversationController } from './conversation.controller';
import { AuthModule } from '../auth/auth.module';
import { NotificationModule } from '../notification/notification.module';
import { StorageModule } from '../storage/storage.module';
import { SessionGuard } from '../common/guards/session/session.guard';

@Module({
  imports: [AuthModule, NotificationModule, StorageModule],
  controllers: [ConversationController],
  providers: [ConversationService, SessionGuard],
})
export class ConversationModule {}
