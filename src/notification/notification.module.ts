import { Module } from '@nestjs/common';
import { NotificationService } from './notification.service';
import { NotificationController } from './notification.controller';
import { AuthModule } from '../auth/auth.module';
import { SessionGuard } from '../common/guards/session/session.guard';

@Module({
  imports: [AuthModule],
  controllers: [NotificationController],
  providers: [NotificationService, SessionGuard],
  exports: [NotificationService],
})
export class NotificationModule {}
