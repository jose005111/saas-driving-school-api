import {
  Body,
  Controller,
  Get,
  Param,
  ParseArrayPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import { PaginacaoQueryDto } from '../../common/dto/paginacao-query.dto';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { AulasTeoricasService } from './aulas-teoricas.service';
import {
  AulasTeoricasQueryDto,
  AtualizarAulaTeoricaDto,
  CancelarAulaTeoricaDto,
  CriarAulaTeoricaDto,
  PresencaDto,
} from './dto/aulas-teoricas.dto';

@ApiTags('Aulas teóricas')
@ApiBearerAuth()
@Controller('aulas-teoricas')
export class AulasTeoricasController {
  constructor(private readonly service: AulasTeoricasService) {}

  @Get() @RequerPermissao('aula_teorica:ver') listar(
    @Query() q: AulasTeoricasQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.listar(
      q,
      r.user!,
      r.concessoes?.get('aula_teorica:ver'),
    );
  }
  @Post() @RequerPermissao('aula_teorica:criar') criar(
    @Body() dto: CriarAulaTeoricaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.criar(
      dto,
      r.user!,
      r.concessoes?.get('aula_teorica:criar'),
    );
  }
  @Get(':id') @RequerPermissao('aula_teorica:ver') detalhe(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.detalhe(
      id,
      r.user!,
      r.concessoes?.get('aula_teorica:ver'),
    );
  }
  @Patch(':id') @RequerPermissao('aula_teorica:editar') editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarAulaTeoricaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.editar(
      id,
      dto,
      r.user!,
      r.concessoes?.get('aula_teorica:editar'),
    );
  }
  @Post(':id/concluir') @RequerPermissao('aula_teorica:editar') concluir(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.transicao(
      id,
      'REALIZADA',
      r.user!,
      r.concessoes?.get('aula_teorica:editar'),
    );
  }
  @Post(':id/cancelar') @RequerPermissao('aula_teorica:cancelar') cancelar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelarAulaTeoricaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.transicao(
      id,
      'CANCELADA',
      r.user!,
      r.concessoes?.get('aula_teorica:cancelar'),
      dto.motivo,
    );
  }
  @Get(':id/presencas') @RequerPermissao('presenca:ver') presencas(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PaginacaoQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.presencas(
      id,
      q,
      r.user!,
      r.concessoes?.get('presenca:ver'),
    );
  }
  @Put(':id/presencas') @RequerPermissao('presenca:registar') registarPresencas(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ParseArrayPipe({ items: PresencaDto })) itens: PresencaDto[],
    @Req() r: AuthRequest,
  ) {
    return this.service.registarPresencas(
      id,
      itens,
      r.user!,
      r.concessoes?.get('presenca:registar'),
    );
  }
}
