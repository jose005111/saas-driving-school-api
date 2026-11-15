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
import { FormacaoService } from './formacao.service';
import {
  AtivoQueryDto,
  AtualizarCategoriaDto,
  AtualizarCurriculoDto,
  AtualizarPacoteDto,
  CategoriasQueryDto,
  CriarCategoriaDto,
  CriarCurriculoDto,
  CriarPacoteDto,
  CurriculosQueryDto,
  PacotesQueryDto,
  SubstituirModulosDto,
} from './dto/formacao.dto';

@ApiTags('Formação')
@ApiBearerAuth()
@Controller()
export class FormacaoController {
  constructor(private readonly service: FormacaoService) {}

  @Get('categorias')
  @RequerPermissao('categoria:ver')
  categorias(@Query() q: CategoriasQueryDto, @Req() req: AuthRequest) {
    return this.service.categorias(q, req.user!);
  }

  @Post('categorias')
  @RequerPermissao('categoria:gerir')
  criarCategoria(@Body() dto: CriarCategoriaDto, @Req() req: AuthRequest) {
    return this.service.criarCategoria(dto, req.user!);
  }

  @Get('categorias/:id')
  @RequerPermissao('categoria:ver')
  categoria(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.categoria(id, req.user!);
  }

  @Patch('categorias/:id')
  @RequerPermissao('categoria:gerir')
  editarCategoria(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarCategoriaDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editarCategoria(id, dto, req.user!);
  }

  @Delete('categorias/:id')
  @RequerPermissao('categoria:gerir')
  @HttpCode(204)
  eliminarCategoria(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.service.eliminarCategoria(id, req.user!);
  }

  @Get('curriculos')
  @RequerPermissao('curriculo:ver')
  curriculos(@Query() q: CurriculosQueryDto, @Req() req: AuthRequest) {
    return this.service.curriculos(q, req.user!);
  }

  @Post('curriculos')
  @RequerPermissao('curriculo:gerir')
  criarCurriculo(@Body() dto: CriarCurriculoDto, @Req() req: AuthRequest) {
    return this.service.criarCurriculo(dto, req.user!);
  }

  @Get('curriculos/:id')
  @RequerPermissao('curriculo:ver')
  curriculo(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.curriculo(id, req.user!);
  }

  @Patch('curriculos/:id')
  @RequerPermissao('curriculo:gerir')
  editarCurriculo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarCurriculoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editarCurriculo(id, dto, req.user!);
  }

  @Delete('curriculos/:id')
  @RequerPermissao('curriculo:gerir')
  @HttpCode(204)
  eliminarCurriculo(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.service.eliminarCurriculo(id, req.user!);
  }

  @Get('curriculos/:id/modulos')
  @RequerPermissao('curriculo:ver')
  modulos(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: AtivoQueryDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.modulos(id, q, req.user!);
  }

  @Put('curriculos/:id/modulos')
  @RequerPermissao('curriculo:gerir')
  substituirModulos(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubstituirModulosDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.substituirModulos(id, dto.modulos, req.user!);
  }

  @Get('pacotes')
  @RequerPermissao('pacote:ver')
  pacotes(@Query() q: PacotesQueryDto, @Req() req: AuthRequest) {
    return this.service.pacotes(q, req.user!);
  }

  @Post('pacotes')
  @RequerPermissao('pacote:gerir')
  criarPacote(@Body() dto: CriarPacoteDto, @Req() req: AuthRequest) {
    return this.service.criarPacote(dto, req.user!);
  }

  @Get('pacotes/:id')
  @RequerPermissao('pacote:ver')
  pacote(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.pacote(id, req.user!);
  }

  @Patch('pacotes/:id')
  @RequerPermissao('pacote:gerir')
  editarPacote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarPacoteDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editarPacote(id, dto, req.user!);
  }

  @Delete('pacotes/:id')
  @RequerPermissao('pacote:gerir')
  @HttpCode(204)
  eliminarPacote(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.service.eliminarPacote(id, req.user!);
  }
}
