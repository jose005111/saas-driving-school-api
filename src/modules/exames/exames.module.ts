import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ElegibilidadeController } from './elegibilidade.controller';
import { ElegibilidadeService } from './elegibilidade.service';
import { ExamesController } from './exames.controller';
import { ExamesService } from './exames.service';

@Module({
  imports: [AuthModule],
  controllers: [ElegibilidadeController, ExamesController],
  providers: [ElegibilidadeService, ExamesService],
  exports: [ElegibilidadeService],
})
export class ExamesModule {}
