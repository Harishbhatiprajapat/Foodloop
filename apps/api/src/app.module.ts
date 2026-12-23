import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { UsersModule } from './users/users.module';
import { DonorsModule } from './donors/donors.module';
import { NgosModule } from './ngos/ngos.module';
import { VolunteersModule } from './volunteers/volunteers.module';
import { FoodListingsModule } from './food-listings/food-listings.module';
import { MatchingModule } from './matching/matching.module';
import { ReservationsModule } from './reservations/reservations.module';
import { PickupsModule } from './pickups/pickups.module';
import { NotificationsModule } from './notifications/notifications.module';
import { JobsModule } from './jobs/jobs.module';
import { ImpactModule } from './impact/impact.module';
import { AdminModule } from './admin/admin.module';
import { UploadsModule } from './uploads/uploads.module';
import { RatingsModule } from './ratings/ratings.module';

@Module({
  imports: [
    AppConfigModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 300,
      },
    ]),
    DatabaseModule,
    AuthModule,
    UsersModule,
    DonorsModule,
    NgosModule,
    VolunteersModule,
    FoodListingsModule,
    MatchingModule,
    ReservationsModule,
    PickupsModule,
    NotificationsModule,
    JobsModule,
    ImpactModule,
    AdminModule,
    UploadsModule,
    RatingsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
