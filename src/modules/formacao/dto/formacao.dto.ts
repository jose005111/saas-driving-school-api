import { Type } from 'class-transformer';
import {
  IsArray,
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
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

export const DATA_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const DINHEIRO_REGEX = /^\d{1,12}(\.\d{1,2})?$/;

export class AtivoQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsIn(['true', 'false']) ativo?: string;
}

export class CategoriasQueryDto extends AtivoQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(14)
  @Max(99)
  idadeMinimaDe?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(14)
  @Max(99)
  idadeMinimaAte?: number;
}

export class CriarCategoriaDto {
  @IsString() @MinLength(1) @MaxLength(10) codigo!: string;
  @IsString() @MinLength(1) @MaxLength(100) nome!: string;
  @IsOptional() @IsString() @MaxLength(300) descricao?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(14)
  @Max(99)
  idadeMinima?: number;
  @IsOptional() @IsBoolean() ativa?: boolean;
}

export class AtualizarCategoriaDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(10) codigo?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) nome?: string;
  @IsOptional() @IsString() @MaxLength(300) descricao?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(14)
  @Max(99)
  idadeMinima?: number;
  @IsOptional() @IsBoolean() ativa?: boolean;
}

export class CurriculosQueryDto extends AtivoQueryDto {
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsIn(['true', 'false']) vigente?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) minAulasTeoricas?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) minAulasPraticas?: number;
}

export class CriarCurriculoDto {
  @IsUUID() categoriaId!: string;
  @IsString() @MinLength(1) @MaxLength(150) nome!: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  aulasTeoricasMinimas?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  aulasPraticasMinimas?: number;
  @IsOptional() @Matches(DATA_REGEX) vigenteDesde?: string;
  @IsOptional() @Matches(DATA_REGEX) vigenteAte?: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
}

export class AtualizarCurriculoDto {
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(150) nome?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  aulasTeoricasMinimas?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  aulasPraticasMinimas?: number;
  @IsOptional() @Matches(DATA_REGEX) vigenteDesde?: string;
  @IsOptional() @Matches(DATA_REGEX) vigenteAte?: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
}

export class ModuloDto {
  @Type(() => Number) @IsInt() @Min(1) ordem!: number;
  @IsString() @MinLength(1) @MaxLength(150) nome!: string;
  @IsIn(['TEORICO', 'PRATICO']) tipo!: 'TEORICO' | 'PRATICO';
  @Type(() => Number) @IsInt() @Min(1) aulasPrevistas!: number;
  @IsOptional() @IsString() descricao?: string;
}

export class SubstituirModulosDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ModuloDto)
  modulos!: ModuloDto[];
}

export class PacotesQueryDto extends AtivoQueryDto {
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @Matches(DINHEIRO_REGEX) precoMin?: string;
  @IsOptional() @Matches(DINHEIRO_REGEX) precoMax?: string;
  @IsOptional() @IsIn(['true', 'false']) incluiTaxasExame?: string;
}

export class CriarPacoteDto {
  @IsUUID() categoriaId!: string;
  @IsString() @MinLength(1) @MaxLength(150) nome!: string;
  @IsOptional() @IsString() @MaxLength(400) descricao?: string;
  @Matches(DINHEIRO_REGEX) preco!: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  aulasTeoricasIncluidas?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  aulasPraticasIncluidas?: number;
  @IsOptional() @IsBoolean() incluiTaxasExame?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) prestacoesMax?: number;
  @IsOptional() @IsBoolean() ativo?: boolean;
}

export class AtualizarPacoteDto {
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(150) nome?: string;
  @IsOptional() @IsString() @MaxLength(400) descricao?: string;
  @IsOptional() @Matches(DINHEIRO_REGEX) preco?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  aulasTeoricasIncluidas?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  aulasPraticasIncluidas?: number;
  @IsOptional() @IsBoolean() incluiTaxasExame?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) prestacoesMax?: number;
  @IsOptional() @IsBoolean() ativo?: boolean;
}
