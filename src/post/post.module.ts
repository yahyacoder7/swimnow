import { Module } from '@nestjs/common';
import { PostService } from './post.service';
import { PostController } from './post.controller';
import { AuthModule } from '../auth/auth.module';
import { SessionGuard } from '../common/guards/session/session.guard';
import { StorageModule } from '../storage/storage.module';
@Module({
  imports: [AuthModule, StorageModule],
  controllers: [PostController],
  providers: [PostService, SessionGuard],
})
export class PostModule {}
