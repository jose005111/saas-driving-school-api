import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import { MatriculasService } from './matriculas.service';
import {
  AtualizarMatriculaDto,
  CancelarMatriculaDto,
  CriarMatriculaDto,
  MatriculasQueryDto,
  ProcessoCartaDto,
  SuspenderMatriculaDto,
} from './dto/matriculas.dto';

@ApiTags('Matrículas')
@ApiBearerAuth()
@Controller('matriculas')
export class MatriculasController {
  constructor(private readonly service: MatriculasService) {}

  @Get()
  @RequerPermissao('matricula:ver')
  listar(@Query() q: MatriculasQueryDto, @Req() req: AuthRequest) {
    return this.service.listar(
      q,
      req.user!,
      req.concessoes?.get('matricula:ver'),
    );
  }

  @Post()
  @RequerPermissao('matricula:criar')
  criar(@Body() dto: CriarMatriculaDto, @Req() req: AuthRequest) {
    return this.service.criar(
      dto,
      req.user!,
      req.concessoes?.get('matricula:criar'),
      !!req.concessoes?.get('desconto:aplicar'),
    );
  }

  @Get(':id')
  @RequerPermissao('matricula:ver')
  detalhe(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.detalhe(
      id,
      req.user!,
      req.concessoes?.get('matricula:ver'),
    );
  }

  @Patch(':id')
  @RequerPermissao('matricula:editar')
  editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarMatriculaDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editar(
      id,
      dto,
      req.user!,
      req.concessoes?.get('matricula:editar'),
      !!req.concessoes?.get('desconto:aplicar'),
    );
  }

  @Post(':id/ativar')
  @RequerPermissao('matricula:editar')
  ativar(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.ativar(
      id,
      req.user!,
      req.concessoes?.get('matricula:editar'),
    );
  }

  @Post(':id/reativar')
  @RequerPermissao('matricula:reativar')
  reativar(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.reativar(
      id,
      req.user!,
      req.concessoes?.get('matricula:reativar'),
    );
  }

  @Post(':id/suspender')
  @RequerPermissao('matricula:suspender')
  suspender(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspenderMatriculaDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.suspender(
      id,
      dto,
      req.user!,
      req.concessoes?.get('matricula:suspender'),
    );
  }

  @Post(':id/concluir')
  @RequerPermissao('matricula:editar')
  concluir(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.concluir(
      id,
      req.user!,
      req.concessoes?.get('matricula:editar'),
    );
  }

  @Post(':id/cancelar')
  @RequerPermissao('matricula:cancelar')
  cancelar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelarMatriculaDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.cancelar(
      id,
      dto,
      req.user!,
      req.concessoes?.get('matricula:cancelar'),
    );
  }

  @Get(':id/progresso')
  @RequerPermissao('matricula:ver')
  progresso(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.progresso(
      id,
      req.user!,
      req.concessoes?.get('matricula:ver'),
    );
  }

  @Get(':id/processo-carta')
  @RequerPermissao('processo_carta:ver')
  processo(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.processo(
      id,
      req.user!,
      req.concessoes?.get('processo_carta:ver'),
    );
  }

  @Put(':id/processo-carta')
  @RequerPermissao('processo_carta:gerir')
  guardarProcesso(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProcessoCartaDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.guardarProcesso(
      id,
      dto,
      req.user!,
      req.concessoes?.get('processo_carta:gerir'),
    );
  }
}
