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
import {
  CancelarSessaoDto,
  CriarSessaoDto,
  EditarSessaoDto,
  InscreverExameDto,
  InscricoesQueryDto,
  ResultadoExameDto,
  SessoesQueryDto,
} from './dto/exames.dto';
import { ExamesService } from './exames.service';

@ApiTags('Exames')
@ApiBearerAuth()
@Controller('exames')
export class ExamesController {
  constructor(private readonly service: ExamesService) {}

  @Get('sessoes')
  @RequerPermissao('exame:ver')
  listar(@Query() q: SessoesQueryDto, @Req() req: AuthRequest) {
    return this.service.listarSessoes(
      q,
      req.user!,
      req.concessoes?.get('exame:ver'),
    );
  }

  @Post('sessoes')
  @RequerPermissao('exame:gerir')
  criar(@Body() dto: CriarSessaoDto, @Req() req: AuthRequest) {
    return this.service.criarSessao(
      dto,
      req.user!,
      req.concessoes?.get('exame:gerir'),
    );
  }

  @Get('sessoes/:id')
  @RequerPermissao('exame:ver')
  detalhe(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.detalheSessao(
      id,
      req.user!,
      req.concessoes?.get('exame:ver'),
    );
  }

  @Patch('sessoes/:id')
  @RequerPermissao('exame:gerir')
  editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarSessaoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editarSessao(
      id,
      dto,
      req.user!,
      req.concessoes?.get('exame:gerir'),
    );
  }

  @Post('sessoes/:id/cancelar')
  @RequerPermissao('exame:gerir')
  cancelar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelarSessaoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.cancelarSessao(
      id,
      dto,
      req.user!,
      req.concessoes?.get('exame:gerir'),
    );
  }

  @Get('sessoes/:id/inscricoes')
  @RequerPermissao('exame:ver')
  inscricoes(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: InscricoesQueryDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.listarInscricoes(
      id,
      q,
      req.user!,
      req.concessoes?.get('exame:ver'),
    );
  }

  @Post('sessoes/:id/inscricoes')
  @RequerPermissao('exame_inscricao:criar')
  inscrever(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InscreverExameDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.inscrever(
      id,
      dto,
      req.user!,
      req.concessoes?.get('exame_inscricao:criar'),
      req.concessoes?.get('exame:gerir'),
    );
  }

  @Patch('inscricoes/:id/resultado')
  @RequerPermissao('exame_inscricao:resultado')
  resultado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResultadoExameDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.resultado(
      id,
      dto,
      req.user!,
      req.concessoes?.get('exame_inscricao:resultado'),
    );
  }

  @Post('inscricoes/:id/cancelar')
  @RequerPermissao('exame_inscricao:criar')
  cancelarInscricao(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.service.cancelarInscricao(
      id,
      req.user!,
      req.concessoes?.get('exame_inscricao:criar'),
    );
  }
}
