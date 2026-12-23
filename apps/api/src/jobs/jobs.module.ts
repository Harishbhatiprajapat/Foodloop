import { Global, Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { JobsService } from './jobs.service';

@Global()
@Module({
  imports: [NotificationsModule],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
