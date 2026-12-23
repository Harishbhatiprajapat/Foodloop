import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { FoodListingsController } from './food-listings.controller';
import { FoodListingsService } from './food-listings.service';

@Module({
  imports: [NotificationsModule],
  controllers: [FoodListingsController],
  providers: [FoodListingsService],
  exports: [FoodListingsService],
})
export class FoodListingsModule {}
