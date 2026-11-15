import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
import { PaginacaoQueryDto } from '../../common/dto/paginacao-query.dto';
import { AcessoService } from './acesso.service';
import {
  AuditoriaQueryDto,
  CriarPerfilDto,
  CriarUtilizadorDto,
  EditarPerfilDto,
  EditarUtilizadorDto,
  EstadoUtilizadorDto,
  SubstituirExcecoesDto,
  SubstituirFiliaisDto,
  SubstituirPerfisDto,
  SubstituirPermissoesPerfilDto,
  UtilizadoresQueryDto,
  PerfisQueryDto,
} from './dto/acesso.dto';

@ApiTags('Utilizadores')
@ApiBearerAuth()
@Controller('utilizadores')
export class UtilizadoresController {
  constructor(private readonly service: AcessoService) {}
  @Get()
  @RequerPermissao('utilizador:ver')
  list(@Query() q: UtilizadoresQueryDto, @Req() req: AuthRequest) {
    return this.service.utilizadores(
      q,
      req.user!,
      q.search,
      q.ativo === undefined ? undefined : q.ativo === 'true',
      q.perfilId,
      q.filialId,
    );
  }
  @Post()
  @RequerPermissao('utilizador:criar')
  create(@Body() dto: CriarUtilizadorDto, @Req() req: AuthRequest) {
    return this.service.criarUtilizador(dto, req.user!);
  }
  @Get(':id')
  @RequerPermissao('utilizador:ver')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.utilizador(id, req.user!);
  }
  @Patch(':id')
  @RequerPermissao('utilizador:editar')
  edit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarUtilizadorDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editarUtilizador(id, dto, req.user!);
  }
  @Patch(':id/estado')
  @RequerPermissao('utilizador:desativar')
  estado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EstadoUtilizadorDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.estadoUtilizador(id, dto.ativo, req.user!);
  }
  @Post(':id/redefinir-senha')
  @RequerPermissao('utilizador:redefinir_senha')
  @HttpCode(200)
  reset(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.redefinirSenha(id, req.user!);
  }
  @Put(':id/perfis')
  @RequerPermissao('utilizador:editar')
  perfis(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubstituirPerfisDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.substituirPerfis(id, dto.perfis, req.user!);
  }
  @Put(':id/filiais')
  @RequerPermissao('utilizador:editar')
  filiais(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubstituirFiliaisDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.substituirFiliais(id, dto.filiais, req.user!);
  }
  @Get(':id/permissoes-efetivas')
  @RequerPermissao('utilizador:ver')
  effective(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.permissoesEfetivas(id, req.user!);
  }
  @Put(':id/permissoes')
  @RequerPermissao('permissao:atribuir')
  exceptions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubstituirExcecoesDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.substituirExcecoes(id, dto.permissoes, req.user!);
  }
}
@ApiTags('Perfis')
@ApiBearerAuth()
@Controller('perfis')
export class PerfisController {
  constructor(private readonly service: AcessoService) {}
  @Get() @RequerPermissao('perfil:ver') list(
    @Query() q: PerfisQueryDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.perfis(q, req.user!);
  }
  @Post() @RequerPermissao('perfil:criar') create(
    @Body() dto: CriarPerfilDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.criarPerfil(dto, req.user!);
  }
  @Get(':id') @RequerPermissao('perfil:ver') get(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.service.perfil(id, req.user!);
  }
  @Patch(':id') @RequerPermissao('perfil:editar') edit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarPerfilDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editarPerfil(id, dto, req.user!);
  }
  @Put(':id/permissoes') @RequerPermissao('perfil:editar') permissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubstituirPermissoesPerfilDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.substituirPermissoesPerfil(
      id,
      dto.permissoes,
      req.user!,
    );
  }
  @Post(':id/duplicar') @RequerPermissao('perfil:criar') duplicate(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.service.duplicarPerfil(id, req.user!);
  }
  @Delete(':id')
  @RequerPermissao('perfil:eliminar')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.eliminarPerfil(id, req.user!);
  }
}
@ApiTags('Permissões')
@ApiBearerAuth()
@Controller('permissoes')
export class PermissoesController {
  constructor(private readonly service: AcessoService) {}
  @Get() @RequerPermissao('permissao:ver') list() {
    return this.service.catalogo();
  }
}
@ApiTags('Auditoria')
@ApiBearerAuth()
@Controller('auditoria')
export class AuditoriaController {
  constructor(private readonly service: AcessoService) {}
  @Get()
  @RequerPermissao('auditoria:ver')
  list(@Query() q: AuditoriaQueryDto, @Req() req: AuthRequest) {
    return this.service.auditoria(
      q,
      req.user!,
      q.utilizadorId,
      q.entidade,
      q.acao,
      q.de,
      q.ate,
    );
  }
}
