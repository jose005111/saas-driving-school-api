import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EscolasService } from './escolas.service';
import { FiliaisService } from './filiais.service';
import { EscolaController, PublicoController } from './escolas.controller';
import { FiliaisController } from './filiais.controller';

@Module({
  imports: [AuthModule],
  controllers: [EscolaController, FiliaisController, PublicoController],
  providers: [EscolasService, FiliaisService],
})
export class EscolasModule {}
