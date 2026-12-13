import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { SessionService } from './session.service';
import { StorageModule } from '../storage/storage.module';
import { SessionGuard } from '../common/guards/session/session.guard';

@Module({
  imports: [StorageModule],
  providers: [AuthService, SessionService, SessionGuard],
  controllers: [AuthController],
  exports: [SessionService],
})
export class AuthModule {}
