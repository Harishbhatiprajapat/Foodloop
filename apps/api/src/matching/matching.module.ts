import { Module } from '@nestjs/common';
import { MatchingController } from './matching.controller';
import { MatchingService } from './matching.service';
import { RoutesService } from './routes.service';

@Module({
  controllers: [MatchingController],
  providers: [MatchingService, RoutesService],
  exports: [MatchingService, RoutesService],
})
export class MatchingModule {}

