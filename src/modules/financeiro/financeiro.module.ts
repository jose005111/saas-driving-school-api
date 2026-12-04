import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import {
  CobrancasController,
  DespesasController,
  PagamentosController,
  ResumoFinanceiroController,
  ServicosCobraveisController,
} from './financeiro.controller';
import { FinanceiroService } from './financeiro.service';
@Module({
  imports: [AuthModule],
  controllers: [
    CobrancasController,
    PagamentosController,
    DespesasController,
    ResumoFinanceiroController,
    ServicosCobraveisController,
  ],
  providers: [FinanceiroService],
})
export class FinanceiroModule {}
