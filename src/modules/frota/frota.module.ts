import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FrotaController } from './frota.controller';
import { FrotaService } from './frota.service';

@Module({
  imports: [AuthModule],
  controllers: [FrotaController],
  providers: [FrotaService],
})
export class FrotaModule {}
