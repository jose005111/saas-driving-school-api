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

const APLICA_A = ['ESTUDANTE', 'INSTRUTOR', 'VEICULO'];
const DATA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class TiposDocumentoQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsIn(APLICA_A) aplicaA?: string;
  @IsOptional() @IsIn(['true', 'false']) ativo?: string;
  @IsOptional() @IsIn(['true', 'false']) obrigatorio?: string;
  @IsOptional() @IsIn(['true', 'false']) temValidade?: string;
  @IsOptional() @IsIn(['true', 'false']) sensivel?: string;
}

export class CriarTipoDocumentoDto {
  @IsIn(APLICA_A) aplicaA!: 'ESTUDANTE' | 'INSTRUTOR' | 'VEICULO';
  @IsString() @MinLength(1) @MaxLength(40) codigo!: string;
  @IsString() @MinLength(1) @MaxLength(120) nome!: string;
  @IsOptional() @IsBoolean() obrigatorio?: boolean;
  @IsOptional() @IsBoolean() temValidade?: boolean;
  @IsOptional() @IsBoolean() sensivel?: boolean;
  @IsOptional() @IsBoolean() ativo?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(32000) ordem?: number;
}

export class AtualizarTipoDocumentoDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(40) codigo?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) nome?: string;
  @IsOptional() @IsBoolean() obrigatorio?: boolean;
  @IsOptional() @IsBoolean() temValidade?: boolean;
  @IsOptional() @IsBoolean() sensivel?: boolean;
  @IsOptional() @IsBoolean() ativo?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(32000) ordem?: number;
}

export class CarregarAnexoDto {
  @IsUUID() tipoDocumentoId!: string;
  @IsOptional() @Matches(DATA_REGEX) validade?: string;
}

export class AnexosQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsUUID() tipoDocumentoId?: string;
}

export class ValidarAnexoDto {
  @IsIn(['VALIDADO', 'REJEITADO']) estado!: 'VALIDADO' | 'REJEITADO';
  @IsOptional() @IsString() @MaxLength(300) observacao?: string;
}
