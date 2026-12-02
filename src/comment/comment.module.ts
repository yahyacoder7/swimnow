import { Module } from '@nestjs/common';
import { CommentService } from './comment.service';
import { CommentController } from './comment.controller';
import { AuthModule } from '../auth/auth.module';
import { SessionGuard } from '../common/guards/session/session.guard';

@Module({
  imports: [AuthModule],
  controllers: [CommentController],
  providers: [CommentService, SessionGuard],
})
export class CommentModule {}
