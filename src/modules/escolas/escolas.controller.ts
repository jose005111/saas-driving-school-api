import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import { Publico } from '../../common/decorators/publico.decorator';
import { EscolasService } from './escolas.service';
import {
  AtualizarConfiguracaoDto,
  AtualizarEscolaDto,
  AtualizarIdentidadeDto,
  SubstituirJanelasDto,
} from './dto/escolas.dto';

@ApiTags('Escola')
@ApiBearerAuth()
@Controller('escola')
export class EscolaController {
  constructor(private readonly service: EscolasService) {}

  @Get()
  @RequerPermissao('escola:ver')
  obter(@Req() req: AuthRequest) {
    return this.service.obter(req.user!);
  }

  @Patch()
  @RequerPermissao('escola:editar')
  atualizar(@Body() dto: AtualizarEscolaDto, @Req() req: AuthRequest) {
    return this.service.atualizar(dto, req.user!);
  }

  @Put('identidade')
  @RequerPermissao('escola_identidade:editar')
  atualizarIdentidade(
    @Body() dto: AtualizarIdentidadeDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.atualizarIdentidade(dto, req.user!);
  }

  @Post('identidade/ficheiros/:tipo')
  @RequerPermissao('escola_identidade:editar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('ficheiro', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  guardarFicheiro(
    @Param('tipo') tipo: string,
    @UploadedFile() ficheiro: Express.Multer.File | undefined,
    @Req() req: AuthRequest,
  ) {
    return this.service.guardarFicheiroIdentidade(tipo, ficheiro, req.user!);
  }

  @Delete('identidade/ficheiros/:tipo')
  @RequerPermissao('escola_identidade:editar')
  removerFicheiro(@Param('tipo') tipo: string, @Req() req: AuthRequest) {
    return this.service.removerFicheiroIdentidade(tipo, req.user!);
  }

  @Get('identidade/ficheiros/:tipo')
  @RequerPermissao('escola:ver')
  async ficheiroIdentidade(
    @Param('tipo') tipo: string,
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ficheiro = await this.service.ficheiroIdentidade(tipo, req.user!);
    res.setHeader('Content-Type', ficheiro.contentType);
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(ficheiro.stream);
  }

  @Put('configuracao')
  @RequerPermissao('escola_configuracao:editar')
  atualizarConfiguracao(
    @Body() dto: AtualizarConfiguracaoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.atualizarConfiguracao(dto, req.user!);
  }

  @Get('janelas-aula-pratica')
  @RequerPermissao('escola:ver')
  janelas(@Req() req: AuthRequest) {
    return this.service.janelas(req.user!);
  }

  @Put('janelas-aula-pratica')
  @RequerPermissao('escola_configuracao:editar')
  substituirJanelas(
    @Body() dto: SubstituirJanelasDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.substituirJanelas(dto.janelas, req.user!);
  }

  @Post('onboarding/passos/:passo/concluir')
  @RequerPermissao('escola:editar')
  @HttpCode(200)
  concluirPasso(@Param('passo') passo: string, @Req() req: AuthRequest) {
    return this.service.concluirPasso(passo, req.user!);
  }

  @Post('onboarding/concluir')
  @RequerPermissao('escola:editar')
  @HttpCode(200)
  concluirOnboarding(@Req() req: AuthRequest) {
    return this.service.concluirOnboarding(req.user!);
  }

  @Get('subscricao')
  @RequerPermissao('subscricao:ver')
  subscricao(@Req() req: AuthRequest) {
    return this.service.subscricao(req.user!);
  }
}

@ApiTags('Público')
@Controller('publico')
export class PublicoController {
  constructor(private readonly service: EscolasService) {}

  @Get('escolas/:slug/identidade')
  @Publico()
  @ApiOperation({ summary: 'Identidade pública da escola (login por slug)' })
  identidade(@Param('slug') slug: string) {
    return this.service.identidadePublica(slug);
  }

  @Get('escolas/:slug/identidade/ficheiros/:tipo')
  @Publico()
  async ficheiroIdentidade(
    @Param('slug') slug: string,
    @Param('tipo') tipo: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ficheiro = await this.service.ficheiroIdentidadePublica(slug, tipo);
    res.setHeader('Content-Type', ficheiro.contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    return new StreamableFile(ficheiro.stream);
  }
}
