import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { AulasPraticasService } from './aulas-praticas.service';
import { AvaliacoesService } from './avaliacoes.service';
import { AulasPraticasQueryDto } from './dto/aulas-praticas.dto';
import { AvaliacoesQueryDto } from './dto/avaliacoes.dto';

@ApiTags('Agenda do instrutor')
@ApiBearerAuth()
@Controller('instrutores')
export class AgendaInstrutorController {
  constructor(private readonly praticas: AulasPraticasService) {}
  @Get(':id/agenda') @RequerPermissao('aula_pratica:ver') agenda(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: AulasPraticasQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.praticas.listar(
      { ...q, instrutorId: id },
      r.user!,
      r.concessoes?.get('aula_pratica:ver'),
    );
  }
}

@ApiTags('Aulas e avaliações do estudante')
@ApiBearerAuth()
@Controller('estudantes')
export class AulasEstudanteController {
  constructor(
    private readonly praticas: AulasPraticasService,
    private readonly avaliacoes: AvaliacoesService,
  ) {}
  @Get(':id/aulas-praticas') @RequerPermissao('aula_pratica:ver') aulas(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: AulasPraticasQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.praticas.listar(
      { ...q, estudanteId: id },
      r.user!,
      r.concessoes?.get('aula_pratica:ver'),
    );
  }
  @Get(':id/avaliacoes') @RequerPermissao('avaliacao:ver') listaAvaliacoes(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: AvaliacoesQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.avaliacoes.listar(
      { ...q, estudanteId: id },
      r.user!,
      r.concessoes?.get('avaliacao:ver'),
    );
  }
}
