import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MatriculasModule } from '../matriculas/matriculas.module';
import { EstudantesController } from './estudantes.controller';
import { EstudantesService } from './estudantes.service';

@Module({
  imports: [AuthModule, MatriculasModule],
  controllers: [EstudantesController],
  providers: [EstudantesService],
})
export class EstudantesModule {}
