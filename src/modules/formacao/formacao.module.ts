import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FormacaoController } from './formacao.controller';
import { FormacaoService } from './formacao.service';

@Module({
  imports: [AuthModule],
  controllers: [FormacaoController],
  providers: [FormacaoService],
})
export class FormacaoModule {}
