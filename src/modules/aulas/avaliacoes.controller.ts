import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { AvaliacoesService } from './avaliacoes.service';
import {
  AtualizarAvaliacaoDto,
  AvaliacoesQueryDto,
  CriarAvaliacaoDto,
} from './dto/avaliacoes.dto';

@ApiTags('Avaliações')
@ApiBearerAuth()
@Controller('avaliacoes')
export class AvaliacoesController {
  constructor(private readonly service: AvaliacoesService) {}
  @Get() @RequerPermissao('avaliacao:ver') listar(
    @Query() q: AvaliacoesQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.listar(q, r.user!, r.concessoes?.get('avaliacao:ver'));
  }
  @Post() @RequerPermissao('avaliacao:registar') criar(
    @Body() dto: CriarAvaliacaoDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.criar(
      dto,
      r.user!,
      r.concessoes?.get('avaliacao:registar'),
    );
  }
  @Get(':id') @RequerPermissao('avaliacao:ver') detalhe(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.detalhe(
      id,
      r.user!,
      r.concessoes?.get('avaliacao:ver'),
    );
  }
  @Patch(':id') @RequerPermissao('avaliacao:registar') editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarAvaliacaoDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.editar(
      id,
      dto,
      r.user!,
      r.concessoes?.get('avaliacao:registar'),
    );
  }
}
