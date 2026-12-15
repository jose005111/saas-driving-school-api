import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import type { Response } from 'express';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import {
  DocumentosService,
  TIPOS_DOCUMENTO,
  type TipoDocumento,
} from './documentos.service';

export class GerarDocumentoDto {
  @IsIn(TIPOS_DOCUMENTO) tipo!: TipoDocumento;
  @IsOptional() @IsUUID() estudanteId?: string;
  @IsOptional() @IsUUID() matriculaId?: string;
  @IsOptional() @IsUUID() pagamentoId?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) de?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) ate?: string;
}
export class AnularDocumentoDto {
  @IsString() @MaxLength(300) motivo!: string;
}

@ApiTags('Documentos emitidos')
@ApiBearerAuth()
@Controller('documentos')
export class DocumentosController {
  constructor(private readonly service: DocumentosService) {}

  @Post('gerar')
  @RequerPermissao('documento:gerar')
  @ApiOperation({ summary: 'Gerar e descarregar um documento PDF' })
  @ApiProduces('application/pdf')
  @ApiOkResponse({
    description: 'PDF; X-Documento-Id e X-Documento-Numero nos cabeçalhos',
    schema: { type: 'string', format: 'binary' },
  })
  async gerar(
    @Body() dto: GerarDocumentoDto,
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.service.gerar(
      dto,
      req.user!,
      req.concessoes?.get('documento:gerar'),
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${dto.tipo.toLowerCase()}-${result.numero ?? result.id}.pdf"`,
    );
    res.setHeader('X-Documento-Id', result.id);
    if (result.numero) res.setHeader('X-Documento-Numero', result.numero);
    return new StreamableFile(result.ficheiro);
  }

  @Get(':id/ficheiro')
  @RequerPermissao('documento:ver')
  @ApiOperation({ summary: 'Descarregar um documento emitido' })
  @ApiProduces('application/pdf')
  @ApiOkResponse({
    description: 'Ficheiro PDF emitido',
    schema: { type: 'string', format: 'binary' },
  })
  async ficheiro(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.service.ficheiro(
      id,
      req.user!,
      req.concessoes?.get('documento:ver'),
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="documento-${result.numero ?? id}.pdf"`,
    );
    return new StreamableFile(result.ficheiro);
  }

  @Post(':id/anular')
  @RequerPermissao('documento:anular')
  anular(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularDocumentoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.anular(
      id,
      dto.motivo,
      req.user!,
      req.concessoes?.get('documento:anular'),
    );
  }
}
