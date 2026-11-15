import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AnexosArquivosController } from './anexos-arquivos.controller';
import { AnexosArquivosService } from './anexos-arquivos.service';
import { AnexosController } from './anexos.controller';
import { AnexosService } from './anexos.service';

@Module({
  imports: [AuthModule],
  controllers: [AnexosController, AnexosArquivosController],
  providers: [AnexosService, AnexosArquivosService],
})
export class AnexosModule {}
