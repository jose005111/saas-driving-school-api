import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import { PaginacaoQueryDto } from '../../common/dto/paginacao-query.dto';
import { TurmasService } from './turmas.service';
import {
  AtualizarTurmaDto,
  CancelarTurmaDto,
  CriarTurmaDto,
  EstadoTurmaDto,
  InscreverTurmaDto,
  RemoverTurmaDto,
  TransferirTurmaDto,
  TurmasQueryDto,
} from './dto/turmas.dto';

@ApiTags('Turmas')
@ApiBearerAuth()
@Controller('turmas')
export class TurmasController {
  constructor(private readonly service: TurmasService) {}
  @Get() @RequerPermissao('turma:ver') listar(
    @Query() q: TurmasQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.listar(q, r.user!, r.concessoes?.get('turma:ver'));
  }
  @Get('anos') @RequerPermissao('turma:ver') anos(@Req() r: AuthRequest) {
    return this.service.anos(r.user!, r.concessoes?.get('turma:ver'));
  }
  @Post() @RequerPermissao('turma:criar') criar(
    @Body() dto: CriarTurmaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.criar(dto, r.user!, r.concessoes?.get('turma:criar'));
  }
  @Get(':id') @RequerPermissao('turma:ver') detalhe(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.detalhe(id, r.user!, r.concessoes?.get('turma:ver'));
  }
  @Patch(':id') @RequerPermissao('turma:editar') editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarTurmaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.editar(
      id,
      dto,
      r.user!,
      r.concessoes?.get('turma:editar'),
    );
  }
  @Patch(':id/estado') @RequerPermissao('turma:editar') estado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EstadoTurmaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.estado(
      id,
      dto.estado,
      dto.dataFimReal,
      r.user!,
      r.concessoes?.get('turma:editar'),
    );
  }
  @Post(':id/cancelar') @RequerPermissao('turma:cancelar') cancelar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelarTurmaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.cancelar(
      id,
      dto.motivo,
      r.user!,
      r.concessoes?.get('turma:cancelar'),
    );
  }
  @Get(':id/estudantes') @RequerPermissao('turma:ver') estudantes(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PaginacaoQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.estudantes(
      id,
      q,
      r.user!,
      r.concessoes?.get('turma:ver'),
    );
  }
  @Post(':id/estudantes') @RequerPermissao('turma_estudante:gerir') inscrever(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InscreverTurmaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.adicionarEstudante(
      id,
      dto.matriculaId,
      r.user!,
      r.concessoes?.get('turma_estudante:gerir'),
    );
  }
  @Delete(':id/estudantes/:matriculaId')
  @RequerPermissao('turma_estudante:gerir')
  remover(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('matriculaId', ParseUUIDPipe) matriculaId: string,
    @Body() dto: RemoverTurmaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.removerEstudante(
      id,
      matriculaId,
      dto?.motivo,
      r.user!,
      r.concessoes?.get('turma_estudante:gerir'),
    );
  }
  @Post(':id/estudantes/:matriculaId/transferir')
  @RequerPermissao('turma_estudante:gerir')
  transferir(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('matriculaId', ParseUUIDPipe) matriculaId: string,
    @Body() dto: TransferirTurmaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.transferir(
      id,
      matriculaId,
      dto.turmaDestinoId,
      dto.motivo,
      r.user!,
      r.concessoes?.get('turma_estudante:gerir'),
    );
  }
  @Get(':id/aulas') @RequerPermissao('aula_teorica:ver') aulas(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PaginacaoQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.aulas(
      id,
      q,
      r.user!,
      r.concessoes?.get('aula_teorica:ver'),
    );
  }
  @Post(':id/aulas/gerar') @RequerPermissao('aula_teorica:criar') gerarAulas(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.gerarAulas(
      id,
      r.user!,
      r.concessoes?.get('aula_teorica:criar'),
    );
  }
}
