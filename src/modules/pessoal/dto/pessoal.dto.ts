import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

const DATA_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DOC_TIPOS = ['BI', 'PASSAPORTE', 'CARTA_RESIDENTE', 'OUTRO'];
const FUNCOES = ['PRATICO', 'TEORICO', 'AMBOS'];

export class InstrutoresQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsIn(FUNCOES) funcao?: string;
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsUUID() filialId?: string;
  @IsOptional() @IsIn(['true', 'false']) ativo?: string;
}

export class CriarInstrutorDto {
  @IsUUID() filialId!: string;
  @IsOptional() @IsUUID() utilizadorId?: string;
  @IsString() @MinLength(1) @MaxLength(200) nomeCompleto!: string;
  @IsOptional() @Matches(DATA_REGEX) dataNascimento?: string;
  @IsOptional() @IsIn(['M', 'F']) genero?: 'M' | 'F';
  @IsOptional() @IsIn(DOC_TIPOS) docTipo?: string;
  @IsString() @MinLength(1) @MaxLength(40) docNumero!: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(300) endereco?: string;
  @IsOptional() @IsIn(FUNCOES) funcao?: string;
  @IsOptional() @IsString() @MaxLength(60) licencaNumero?: string;
  @IsOptional() @Matches(DATA_REGEX) licencaValidade?: string;
  @IsOptional() @Matches(DATA_REGEX) dataAdmissao?: string;
  @IsOptional() @IsString() observacoes?: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  categoriaIds?: string[];
}

export class AtualizarInstrutorDto {
  @IsOptional() @IsUUID() utilizadorId?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) nomeCompleto?: string;
  @IsOptional() @Matches(DATA_REGEX) dataNascimento?: string;
  @IsOptional() @IsIn(['M', 'F']) genero?: 'M' | 'F';
  @IsOptional() @IsIn(DOC_TIPOS) docTipo?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(40) docNumero?: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(300) endereco?: string;
  @IsOptional() @IsIn(FUNCOES) funcao?: string;
  @IsOptional() @IsString() @MaxLength(60) licencaNumero?: string;
  @IsOptional() @Matches(DATA_REGEX) licencaValidade?: string;
  @IsOptional() @Matches(DATA_REGEX) dataAdmissao?: string;
  @IsOptional() @IsString() observacoes?: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
}

export class SubstituirCategoriasDto {
  @IsArray() @IsUUID('4', { each: true }) categoriaIds!: string[];
}

export class FuncionariosQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsUUID() filialId?: string;
  @IsOptional() @IsIn(['true', 'false']) ativo?: string;
  @IsOptional() @IsString() @MaxLength(100) cargo?: string;
}

export class CriarFuncionarioDto {
  @IsUUID() filialId!: string;
  @IsOptional() @IsUUID() utilizadorId?: string;
  @IsString() @MinLength(1) @MaxLength(200) nomeCompleto!: string;
  @IsOptional() @IsString() @MaxLength(100) cargo?: string;
  @IsOptional() @IsIn(DOC_TIPOS) docTipo?: string;
  @IsString() @MinLength(1) @MaxLength(40) docNumero!: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @Matches(DATA_REGEX) dataAdmissao?: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
}

export class AtualizarFuncionarioDto {
  @IsOptional() @IsUUID() utilizadorId?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) nomeCompleto?: string;
  @IsOptional() @IsString() @MaxLength(100) cargo?: string;
  @IsOptional() @IsIn(DOC_TIPOS) docTipo?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(40) docNumero?: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @Matches(DATA_REGEX) dataAdmissao?: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
}

export class EstadoAtivoDto {
  @IsBoolean() ativo!: boolean;
}
