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
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import { AnexosArquivosService } from './anexos-arquivos.service';
import {
  AnexosQueryDto,
  CarregarAnexoDto,
  ValidarAnexoDto,
} from './dto/anexos.dto';

function temSensivel(req: AuthRequest): boolean {
  return !!req.concessoes?.get('anexo_sensivel:ver');
}

@ApiTags('Anexos')
@ApiBearerAuth()
@Controller()
export class AnexosArquivosController {
  constructor(private readonly service: AnexosArquivosService) {}

  @Get('estudantes/:id/anexos')
  @RequerPermissao('anexo:ver')
  anexosEstudante(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: AnexosQueryDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.listar(
      'ESTUDANTE',
      id,
      q,
      req.user!,
      req.concessoes?.get('anexo:ver'),
      temSensivel(req),
    );
  }

  @Post('estudantes/:id/anexos')
  @RequerPermissao('anexo:carregar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('ficheiro', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  carregarEstudante(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CarregarAnexoDto,
    @UploadedFile() ficheiro: Express.Multer.File | undefined,
    @Req() req: AuthRequest,
  ) {
    return this.service.carregar(
      'ESTUDANTE',
      id,
      dto,
      ficheiro,
      req.user!,
      req.concessoes?.get('anexo:carregar'),
      temSensivel(req),
    );
  }

  @Get('instrutores/:id/anexos')
  @RequerPermissao('anexo:ver')
  anexosInstrutor(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: AnexosQueryDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.listar(
      'INSTRUTOR',
      id,
      q,
      req.user!,
      req.concessoes?.get('anexo:ver'),
      temSensivel(req),
    );
  }

  @Post('instrutores/:id/anexos')
  @RequerPermissao('anexo:carregar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('ficheiro', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  carregarInstrutor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CarregarAnexoDto,
    @UploadedFile() ficheiro: Express.Multer.File | undefined,
    @Req() req: AuthRequest,
  ) {
    return this.service.carregar(
      'INSTRUTOR',
      id,
      dto,
      ficheiro,
      req.user!,
      req.concessoes?.get('anexo:carregar'),
      temSensivel(req),
    );
  }

  @Get('veiculos/:id/anexos')
  @RequerPermissao('anexo:ver')
  anexosVeiculo(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: AnexosQueryDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.listar(
      'VEICULO',
      id,
      q,
      req.user!,
      req.concessoes?.get('anexo:ver'),
      temSensivel(req),
    );
  }

  @Post('veiculos/:id/anexos')
  @RequerPermissao('anexo:carregar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('ficheiro', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  carregarVeiculo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CarregarAnexoDto,
    @UploadedFile() ficheiro: Express.Multer.File | undefined,
    @Req() req: AuthRequest,
  ) {
    return this.service.carregar(
      'VEICULO',
      id,
      dto,
      ficheiro,
      req.user!,
      req.concessoes?.get('anexo:carregar'),
      temSensivel(req),
    );
  }

  @Get('anexos/:id/ficheiro')
  @RequerPermissao('anexo:ver')
  async ficheiro(
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
    @Req() req: AuthRequest,
  ) {
    const ficheiro = await this.service.ficheiro(
      id,
      req.user!,
      req.concessoes?.get('anexo:ver'),
      temSensivel(req),
    );
    res.setHeader(
      'Content-Type',
      ficheiro.mimeType ?? 'application/octet-stream',
    );
    const nome = (ficheiro.nomeOriginal ?? 'anexo').replace(/["\r\n]/g, '_');
    const nomeAscii = nome.replace(/[^\x20-\x7e]/g, '_');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${nomeAscii}"; filename*=UTF-8''${encodeURIComponent(nome)}`,
    );
    return new StreamableFile(ficheiro.stream);
  }

  @Patch('anexos/:id/validacao')
  @RequerPermissao('anexo:validar')
  validar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ValidarAnexoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.validar(
      id,
      dto,
      req.user!,
      req.concessoes?.get('anexo:validar'),
      temSensivel(req),
    );
  }

  @Delete('anexos/:id')
  @RequerPermissao('anexo:eliminar')
  eliminar(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.eliminar(
      id,
      req.user!,
      req.concessoes?.get('anexo:eliminar'),
    );
  }
}
