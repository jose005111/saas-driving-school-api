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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import { PaginacaoQueryDto } from '../../common/dto/paginacao-query.dto';
import { EstudantesService } from './estudantes.service';
import {
  AtualizarEstudanteDto,
  CriarEstudanteDto,
  EstadoEstudanteDto,
  EstudantesQueryDto,
  PesquisaEstudantesQueryDto,
} from './dto/estudantes.dto';

@ApiTags('Estudantes')
@ApiBearerAuth()
@Controller('estudantes')
export class EstudantesController {
  constructor(private readonly service: EstudantesService) {}

  @Get()
  @RequerPermissao('estudante:ver')
  listar(@Query() q: EstudantesQueryDto, @Req() req: AuthRequest) {
    return this.service.listar(
      q,
      req.user!,
      req.concessoes?.get('estudante:ver'),
    );
  }

  @Get('pesquisa')
  @RequerPermissao('estudante:ver')
  pesquisa(@Query() q: PesquisaEstudantesQueryDto, @Req() req: AuthRequest) {
    return this.service.pesquisa(
      q,
      req.user!,
      req.concessoes?.get('estudante:ver'),
    );
  }

  @Post()
  @RequerPermissao('estudante:criar')
  criar(@Body() dto: CriarEstudanteDto, @Req() req: AuthRequest) {
    return this.service.criar(
      dto,
      req.user!,
      req.concessoes?.get('estudante:criar'),
      !!req.concessoes?.get('desconto:aplicar'),
    );
  }

  @Get(':id')
  @RequerPermissao('estudante:ver')
  detalhe(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.detalhe(
      id,
      req.user!,
      req.concessoes?.get('estudante:ver'),
    );
  }

  @Get(':id/resumo')
  @RequerPermissao('estudante:ver')
  resumo(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.resumo(
      id,
      req.user!,
      req.concessoes?.get('estudante:ver'),
    );
  }

  @Patch(':id')
  @RequerPermissao('estudante:editar')
  editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarEstudanteDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editar(
      id,
      dto,
      req.user!,
      req.concessoes?.get('estudante:editar'),
    );
  }

  @Patch(':id/estado')
  @RequerPermissao('estudante:editar')
  estado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EstadoEstudanteDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.atualizarEstado(
      id,
      dto,
      req.user!,
      req.concessoes?.get('estudante:editar'),
    );
  }

  @Delete(':id')
  @RequerPermissao('estudante:eliminar')
  eliminar(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.eliminar(
      id,
      req.user!,
      req.concessoes?.get('estudante:eliminar'),
    );
  }

  @Post(':id/foto')
  @RequerPermissao('estudante:editar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('ficheiro', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  foto(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() ficheiro: Express.Multer.File | undefined,
    @Req() req: AuthRequest,
  ) {
    return this.service.foto(
      id,
      ficheiro,
      req.user!,
      req.concessoes?.get('estudante:editar'),
    );
  }

  @Get(':id/matriculas')
  @RequerPermissao('matricula:ver')
  matriculas(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PaginacaoQueryDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.matriculas(
      id,
      q.page,
      q.limit,
      req.user!,
      req.concessoes?.get('matricula:ver'),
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

  @Get(':id/documentos-emitidos')
  @RequerPermissao('documento:ver')
  documentosEmitidos(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PaginacaoQueryDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.documentosEmitidos(
      id,
      q.page,
      q.limit,
      req.user!,
      req.concessoes?.get('documento:ver'),
    );
  }
}
