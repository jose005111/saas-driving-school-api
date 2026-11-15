import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PessoalController } from './pessoal.controller';
import { PessoalService } from './pessoal.service';

@Module({
  imports: [AuthModule],
  controllers: [PessoalController],
  providers: [PessoalService],
})
export class PessoalModule {}
