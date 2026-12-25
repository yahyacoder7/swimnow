import { Module } from '@nestjs/common';
import { FriendshipService } from './friendship.service';
import { FriendshipController } from './friendship.controller';
import { NotificationModule } from '../notification/notification.module';
import { AuthModule } from '../auth/auth.module';
import { SessionGuard } from '../common/guards/session/session.guard';

@Module({
  imports: [AuthModule, NotificationModule],
  controllers: [FriendshipController],
  providers: [FriendshipService, SessionGuard],
})
export class FriendshipModule {}
