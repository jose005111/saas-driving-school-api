import { Module } from '@nestjs/common';
import { AulasTeoricasController } from './aulas-teoricas.controller';
import { AulasTeoricasService } from './aulas-teoricas.service';
import { AulasPraticasController } from './aulas-praticas.controller';
import { AulasPraticasService } from './aulas-praticas.service';
import { AvaliacoesController } from './avaliacoes.controller';
import { AvaliacoesService } from './avaliacoes.service';
import {
  AgendaInstrutorController,
  AulasEstudanteController,
} from './aulas-consultas.controller';

@Module({
  controllers: [
    AulasTeoricasController,
    AulasPraticasController,
    AvaliacoesController,
    AgendaInstrutorController,
    AulasEstudanteController,
  ],
  providers: [AulasTeoricasService, AulasPraticasService, AvaliacoesService],
})
export class AulasModule {}
