import {
  Controller,
  Get,
  Param,
  Query,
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
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import type { Response } from 'express';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { RelatoriosService } from './relatorios.service';

const data = /^\d{4}-\d{2}-\d{2}$/;

export class ExportarRelatorioQueryDto {
  @IsIn(['pdf', 'xlsx']) formato!: 'pdf' | 'xlsx';
  @IsOptional() @Matches(data) de?: string;
  @IsOptional() @Matches(data) ate?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) ano?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  turmaAno?: number;
  @IsOptional() @IsUUID() filialId?: string;
  @IsOptional() @IsUUID() turmaId?: string;
  @IsOptional() @IsUUID() estudanteId?: string;
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsUUID() instrutorId?: string;
  @IsOptional() @IsUUID() veiculoId?: string;
  @IsOptional() @IsString() estado?: string;
  @IsOptional() @IsString() tipo?: string;
  @IsOptional() @IsString() metodo?: string;
  @IsOptional() @IsString() categoria?: string;
  @IsOptional() @IsString() turno?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsIn(['true', 'false']) emAtraso?: string;
  @IsOptional() @IsIn(['true', 'false']) comVagas?: string;
  @IsOptional() @IsIn(['true', 'false']) semInstrutor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) minVagasLivres?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(7) diaSemana?: number;
  @IsOptional() @Matches(data) dataInicioDe?: string;
  @IsOptional() @Matches(data) dataInicioAte?: string;
  @IsOptional() @Matches(data) dataFimPrevistaDe?: string;
  @IsOptional() @Matches(data) dataFimPrevistaAte?: string;
}

@ApiTags('Relatórios')
@ApiBearerAuth()
@Controller('relatorios')
export class RelatoriosController {
  constructor(private readonly service: RelatoriosService) {}

  @Get()
  @RequerPermissao('relatorio:ver')
  catalogo(@Req() req: AuthRequest) {
    return this.service.catalogo(req.concessoes!);
  }

  @Get(':codigo/exportar')
  @RequerPermissao('relatorio:exportar')
  @ApiOperation({ summary: 'Exportar relatório em PDF ou XLSX' })
  @ApiProduces(
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @ApiOkResponse({
    description: 'Relatório em formato binário solicitado',
    schema: { type: 'string', format: 'binary' },
  })
  async exportar(
    @Param('codigo') codigo: string,
    @Query() q: ExportarRelatorioQueryDto,
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ficheiro = await this.service.exportar(
      codigo,
      q,
      req.user!,
      req.concessoes!,
    );
    res.setHeader('Content-Type', ficheiro.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${ficheiro.nome}"`,
    );
    return new StreamableFile(ficheiro.buffer);
  }
}
