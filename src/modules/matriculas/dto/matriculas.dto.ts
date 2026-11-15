import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

export const DATA_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const DINHEIRO_REGEX = /^\d{1,12}(\.\d{1,2})?$/;
export const ESTADOS_MATRICULA = [
  'PENDENTE',
  'ATIVA',
  'SUSPENSA',
  'CONCLUIDA',
  'CANCELADA',
  'DESISTENTE',
  'TRANSFERIDA',
];

export class PlanoPagamentoDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(360) prestacoes!: number;
  @Matches(DATA_REGEX) primeiroVencimento!: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3650)
  intervaloDias?: number;
  @IsOptional() @IsBoolean() mensal?: boolean;
}

export class CriarMatriculaBlocoDto {
  @IsUUID() categoriaId!: string;
  @IsOptional() @IsUUID() pacoteId?: string;
  @IsOptional() @IsUUID() curriculoId?: string;
  @IsOptional() @Matches(DINHEIRO_REGEX) precoAcordado?: string;
  @IsOptional() @Matches(DINHEIRO_REGEX) desconto?: string;
  @IsOptional() @IsString() @MaxLength(300) descontoMotivo?: string;
  @IsOptional() @IsIn(['ATIVA', 'PENDENTE']) criarComo?: 'ATIVA' | 'PENDENTE';
  @IsOptional() @IsUUID() turmaId?: string;
  @IsOptional() @Matches(DATA_REGEX) dataMatricula?: string;
  @IsOptional()
  @ValidateNested()
  @Type(() => PlanoPagamentoDto)
  planoPagamento?: PlanoPagamentoDto;
}

export class CriarMatriculaDto extends CriarMatriculaBlocoDto {
  @IsUUID() estudanteId!: string;
}

export class MatriculasQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsUUID() estudanteId?: string;
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsIn(ESTADOS_MATRICULA) estado?: string;
  @IsOptional() @IsUUID() turmaId?: string;
  @IsOptional() @IsIn(['true', 'false']) semTurma?: string;
  @IsOptional() @IsUUID() filialId?: string;
}

export class AtualizarMatriculaDto {
  @IsOptional() @IsUUID() pacoteId?: string;
  @IsOptional() @Matches(DINHEIRO_REGEX) precoAcordado?: string;
  @IsOptional() @Matches(DINHEIRO_REGEX) desconto?: string;
  @IsOptional() @IsString() @MaxLength(300) descontoMotivo?: string;
  @IsOptional() @IsString() observacoes?: string;
}

export class SuspenderMatriculaDto {
  @IsString() motivo!: string;
}

export class CancelarMatriculaDto {
  @IsIn(['CANCELADA', 'DESISTENTE', 'TRANSFERIDA']) tipo!:
    'CANCELADA' | 'DESISTENTE' | 'TRANSFERIDA';
  @IsString() motivo!: string;
}

export class ProcessoCartaDto {
  @IsIn([
    'EM_PREPARACAO',
    'SUBMETIDO',
    'EM_ANALISE',
    'PRONTA',
    'ENTREGUE',
    'REJEITADO',
  ])
  estado!:
    | 'EM_PREPARACAO'
    | 'SUBMETIDO'
    | 'EM_ANALISE'
    | 'PRONTA'
    | 'ENTREGUE'
    | 'REJEITADO';
  @IsOptional() @IsString() @MaxLength(60) numeroProcesso?: string;
  @IsOptional() @Matches(DATA_REGEX) dataSubmissao?: string;
  @IsOptional() @Matches(DATA_REGEX) dataEmissao?: string;
  @IsOptional() @Matches(DATA_REGEX) dataEntrega?: string;
  @IsOptional() @IsString() observacoes?: string;
}
