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
  MinLength,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

const DATA_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DINHEIRO_REGEX = /^\d{1,12}(\.\d{1,2})?$/;
const ESTADOS = ['DISPONIVEL', 'EM_MANUTENCAO', 'INATIVO'];
const COMBUSTIVEIS = ['GASOLINA', 'GASOLEO', 'ELETRICO', 'HIBRIDO', 'OUTRO'];
const TRANSMISSOES = ['MANUAL', 'AUTOMATICA'];

export class VeiculosQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsIn(ESTADOS) estado?: string;
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsUUID() filialId?: string;
  @IsOptional() @IsIn(COMBUSTIVEIS) combustivel?: string;
  @IsOptional() @IsIn(TRANSMISSOES) transmissao?: string;
  @IsOptional() @IsIn(['true', 'false']) duplaComando?: string;
}

export class CriarVeiculoDto {
  @IsUUID() filialId!: string;
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsString() @MinLength(1) @MaxLength(20) placa!: string;
  @IsString() @MinLength(1) @MaxLength(60) marca!: string;
  @IsString() @MinLength(1) @MaxLength(60) modelo!: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(2100)
  anoFabrico?: number;
  @IsOptional() @IsString() @MaxLength(30) cor?: string;
  @IsOptional() @IsIn(COMBUSTIVEIS) combustivel?: string;
  @IsOptional() @IsIn(TRANSMISSOES) transmissao?: string;
  @IsOptional() @IsBoolean() duplaComando?: boolean;
  @IsOptional() @IsString() @MaxLength(40) chassi?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quilometragemAtual?: number;
  @IsOptional() @Matches(DATA_REGEX) dataAquisicao?: string;
  @IsOptional() @IsIn(ESTADOS) estado?: string;
  @IsOptional() @IsString() observacoes?: string;
}

export class AtualizarVeiculoDto {
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(20) placa?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) marca?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) modelo?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(2100)
  anoFabrico?: number;
  @IsOptional() @IsString() @MaxLength(30) cor?: string;
  @IsOptional() @IsIn(COMBUSTIVEIS) combustivel?: string;
  @IsOptional() @IsIn(TRANSMISSOES) transmissao?: string;
  @IsOptional() @IsBoolean() duplaComando?: boolean;
  @IsOptional() @IsString() @MaxLength(40) chassi?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quilometragemAtual?: number;
  @IsOptional() @Matches(DATA_REGEX) dataAquisicao?: string;
  @IsOptional() @IsString() observacoes?: string;
}

export class EstadoVeiculoDto {
  @IsIn(ESTADOS) estado!: 'DISPONIVEL' | 'EM_MANUTENCAO' | 'INATIVO';
}

export class CriarManutencaoDto {
  @IsIn(['PREVENTIVA', 'CORRETIVA', 'INSPECAO']) tipo!: string;
  @IsString() @MinLength(1) @MaxLength(400) descricao!: string;
  @IsOptional() @Matches(DATA_REGEX) dataManutencao?: string;
  @IsOptional() @Matches(DINHEIRO_REGEX) custo?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) quilometragem?: number;
  @IsOptional() @IsString() @MaxLength(150) oficina?: string;
  @IsOptional() @Matches(DATA_REGEX) proximaData?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  proximaQuilometragem?: number;
}

export class CriarAbastecimentoDto {
  @IsOptional() @Matches(DATA_REGEX) dataAbastecimento?: string;
  @Matches(DINHEIRO_REGEX) litros!: string;
  @IsOptional() @Matches(DINHEIRO_REGEX) valor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) quilometragem?: number;
  @IsOptional() @IsString() @MaxLength(120) posto?: string;
}
