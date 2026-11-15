import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

export const SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const COR_REGEX = /^#[0-9A-Fa-f]{6}$/;
export const HORA_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DECIMAL_REGEX = /^\d{1,3}(\.\d{1,2})?$/;

export class AtualizarEscolaDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) nome?: string;
  @IsOptional() @IsString() @MaxLength(60) nomeCurto?: string;
  @IsOptional() @Matches(SLUG_REGEX) @MaxLength(60) slug?: string;
  @IsOptional() @IsString() @MaxLength(30) nif?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
  @IsOptional() @IsString() @MaxLength(200) website?: string;
  @IsOptional() @IsString() @MaxLength(300) endereco?: string;
  @IsOptional() @IsString() @MaxLength(80) provincia?: string;
  @IsOptional() @IsString() @MaxLength(80) municipio?: string;
  @IsOptional() @IsString() @MaxLength(60) alvaraNumero?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) alvaraValidade?: string;
}

export class AtualizarIdentidadeDto {
  @IsOptional() @Matches(COR_REGEX) corPrimaria?: string;
  @IsOptional() @Matches(COR_REGEX) corSecundaria?: string;
  @IsOptional() @Matches(COR_REGEX) corDestaque?: string;
  @IsOptional()
  @IsIn(['CLARO', 'ESCURO', 'SISTEMA'])
  temaPadrao?: 'CLARO' | 'ESCURO' | 'SISTEMA';
  @IsOptional() @IsString() @MaxLength(60) fonte?: string;
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  cabecalhoDocumentos?: string;
  @IsOptional() @IsString() @MaxLength(2000) rodapeDocumentos?: string;
}

export class AtualizarConfiguracaoDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  duracaoAulaPraticaMin?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  duracaoAulaTeoricaMin?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  antecedenciaCancelamentoHoras?: number;
  @IsOptional() @IsBoolean() agendarSemPagamentoEmDia?: boolean;
  @IsOptional() @Matches(DECIMAL_REGEX) notaMaxima?: string;
  @IsOptional() @Matches(DECIMAL_REGEX) notaMinimaAprovacao?: string;
}

export class JanelaDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  diaSemana!: number;
  @Matches(HORA_REGEX) horaInicio!: string;
  @Matches(HORA_REGEX) horaFim!: string;
}

export class SubstituirJanelasDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => JanelaDto)
  janelas!: JanelaDto[];
}

export class FiliaisQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsIn(['true', 'false']) ativa?: string;
  @IsOptional() @IsIn(['true', 'false']) principal?: string;
  @IsOptional() @IsString() @MaxLength(80) provincia?: string;
  @IsOptional() @IsString() @MaxLength(80) municipio?: string;
}

export class CriarFilialDto {
  @IsString() @MinLength(1) @MaxLength(20) codigo!: string;
  @IsString() @MinLength(1) @MaxLength(150) nome!: string;
  @IsOptional() @IsString() @MaxLength(300) endereco?: string;
  @IsOptional() @IsString() @MaxLength(80) provincia?: string;
  @IsOptional() @IsString() @MaxLength(80) municipio?: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsBoolean() principal?: boolean;
  @IsOptional() @IsBoolean() ativa?: boolean;
}

export class AtualizarFilialDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(20) codigo?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(150) nome?: string;
  @IsOptional() @IsString() @MaxLength(300) endereco?: string;
  @IsOptional() @IsString() @MaxLength(80) provincia?: string;
  @IsOptional() @IsString() @MaxLength(80) municipio?: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
  @IsOptional() @IsEmail() email?: string;
}

export class EstadoFilialDto {
  @IsBoolean() ativa!: boolean;
}
