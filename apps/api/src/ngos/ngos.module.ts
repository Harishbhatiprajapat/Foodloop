import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { NgosController } from './ngos.controller';
import { NgosService } from './ngos.service';

@Module({
  imports: [NotificationsModule],
  controllers: [NgosController],
  providers: [NgosService],
  exports: [NgosService],
})
export class NgosModule {}

