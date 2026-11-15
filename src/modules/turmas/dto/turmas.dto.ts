import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';
import { PartialType } from '@nestjs/swagger';

const estados = [
  'PLANEADA',
  'ABERTA',
  'EM_CURSO',
  'CONCLUIDA',
  'CANCELADA',
] as const;
const turnos = ['MANHA', 'TARDE', 'NOITE', 'FIM_SEMANA'] as const;

export class TurmasQueryDto extends PaginacaoQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) ano?: number;
  @IsOptional() @IsIn(estados) estado?: string;
  @IsOptional() @IsUUID() filialId?: string;
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsUUID() instrutorId?: string;
  @IsOptional() @IsIn(turnos) turno?: string;
  @IsOptional() @IsIn(['true', 'false']) comVagas?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) dataInicioDe?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) dataInicioAte?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) dataFimPrevistaDe?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) dataFimPrevistaAte?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(32767)
  minVagasLivres?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(7) diaSemana?: number;
  @IsOptional() @IsIn(['true', 'false']) semInstrutor?: string;
  @IsOptional()
  @IsIn(['ano', 'dataInicio', 'codigo', 'nome', 'estado', 'vagasLivres'])
  declare ordenar?: string;
}

export class CriarTurmaDto {
  @IsString() @MaxLength(40) codigo!: string;
  @IsString() @MaxLength(150) nome!: string;
  @IsUUID() categoriaId!: string;
  @IsOptional() @IsUUID() curriculoId?: string;
  @IsUUID() filialId!: string;
  @IsOptional() @IsUUID() instrutorResponsavelId?: string;
  @IsIn(turnos) turno!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) dataInicio!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) dataFimPrevista!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(32767) vagas!: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  diasSemana!: number[];
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) horaInicio!: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) horaFim!: string;
  @IsOptional() @IsString() @MaxLength(150) local?: string;
  @IsOptional() @IsString() observacoes?: string;
  @IsOptional() @IsIn(estados) estado?: string;
  @IsOptional() @Type(() => Number) @IsInt() ano?: number;
}

export class AtualizarTurmaDto extends PartialType(CriarTurmaDto) {}

export class EstadoTurmaDto {
  @IsIn(['ABERTA', 'EM_CURSO', 'CONCLUIDA']) estado!: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) dataFimReal?: string;
}
export class CancelarTurmaDto {
  @IsString() @MaxLength(300) motivo!: string;
}
export class InscreverTurmaDto {
  @IsUUID() matriculaId!: string;
}
export class RemoverTurmaDto {
  @IsOptional() @IsString() @MaxLength(300) motivo?: string;
}
export class TransferirTurmaDto {
  @IsUUID() turmaDestinoId!: string;
  @IsOptional() @IsString() @MaxLength(300) motivo?: string;
}
