import { Type } from 'class-transformer';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

const tipos = [
  'AULA_PRATICA',
  'SIMULACRO_TEORICO',
  'SIMULACRO_PRATICO',
  'PROVA_INTERNA',
] as const;
export class AvaliacoesQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsUUID() matriculaId?: string;
  @IsOptional() @IsUUID() estudanteId?: string;
  @IsOptional() @IsIn(tipos) tipo?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) de?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) ate?: string;
}
export class CriarAvaliacaoDto {
  @IsUUID() matriculaId!: string;
  @IsOptional() @IsUUID() aulaPraticaId?: string;
  @IsOptional() @IsUUID() moduloId?: string;
  @IsOptional() @IsUUID() avaliadorId?: string;
  @IsIn(tipos) tipo!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) dataAvaliacao!: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999.99)
  nota?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(999.99)
  notaMaxima?: number;
  @IsOptional() @IsIn(['APTO', 'NAO_APTO']) resultado?: string;
  @IsOptional() @IsString() observacoes?: string;
}
export class AtualizarAvaliacaoDto {
  @IsOptional() @IsUUID() aulaPraticaId?: string;
  @IsOptional() @IsUUID() moduloId?: string;
  @IsOptional() @IsUUID() avaliadorId?: string;
  @IsOptional() @IsIn(tipos) tipo?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) dataAvaliacao?: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999.99)
  nota?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(999.99)
  notaMaxima?: number;
  @IsOptional() @IsIn(['APTO', 'NAO_APTO']) resultado?: string;
  @IsOptional() @IsString() observacoes?: string;
}
