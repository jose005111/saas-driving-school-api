import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AcessoService } from './acesso.service';
import {
  AuditoriaController,
  PerfisController,
  PermissoesController,
  UtilizadoresController,
} from './acesso.controller';
@Module({
  imports: [AuthModule],
  controllers: [
    AuditoriaController,
    PerfisController,
    PermissoesController,
    UtilizadoresController,
  ],
  providers: [AcessoService],
})
export class AcessoModule {}
