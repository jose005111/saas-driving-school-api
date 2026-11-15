import { Type } from 'class-transformer';
import {
  IsEmail,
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
import { CriarMatriculaBlocoDto } from '../../matriculas/dto/matriculas.dto';

const DATA_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const DOC_TIPOS = ['BI', 'PASSAPORTE', 'CARTA_RESIDENTE', 'OUTRO'];
export const ESTADOS_ESTUDANTE = [
  'ATIVO',
  'INATIVO',
  'CONCLUIDO',
  'DESISTENTE',
];
const ESTADOS_CIVIS = [
  'SOLTEIRO',
  'CASADO',
  'UNIAO_DE_FACTO',
  'DIVORCIADO',
  'VIUVO',
];

export class EstudantesQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsIn(ESTADOS_ESTUDANTE) estado?: string;
  @IsOptional() @IsUUID() filialId?: string;
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsUUID() turmaId?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  turmaAno?: number;
  @IsOptional() @IsIn(['true', 'false']) emAtraso?: string;
}

export class PesquisaEstudantesQueryDto {
  @IsString() q!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10) limit = 8;
}

export class CriarEstudanteDto {
  @IsUUID() filialId!: string;
  @IsString() @MinLength(1) @MaxLength(200) nomeCompleto!: string;
  @IsOptional() @Matches(DATA_REGEX) dataNascimento?: string;
  @IsOptional() @IsIn(['M', 'F']) genero?: 'M' | 'F';
  @IsOptional() @IsIn(ESTADOS_CIVIS) estadoCivil?: string;
  @IsOptional() @IsString() @MaxLength(60) nacionalidade?: string;
  @IsOptional() @IsString() @MaxLength(100) naturalidade?: string;
  @IsIn(DOC_TIPOS) docTipo!: string;
  @IsString() @MinLength(1) @MaxLength(40) docNumero!: string;
  @IsOptional() @Matches(DATA_REGEX) docValidade?: string;
  @IsOptional() @IsString() @MaxLength(30) nif?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
  @IsOptional() @IsString() @MaxLength(30) telefoneAlternativo?: string;
  @IsOptional() @IsString() @MaxLength(300) endereco?: string;
  @IsOptional() @IsString() @MaxLength(80) provincia?: string;
  @IsOptional() @IsString() @MaxLength(80) municipio?: string;
  @IsOptional() @IsString() @MaxLength(100) bairro?: string;
  @IsOptional() @IsString() @MaxLength(200) nomePai?: string;
  @IsOptional() @IsString() @MaxLength(200) nomeMae?: string;
  @IsOptional() @IsString() @MaxLength(200) contactoEmergenciaNome?: string;
  @IsOptional() @IsString() @MaxLength(30) contactoEmergenciaTelefone?: string;
  @IsOptional() @IsString() observacoes?: string;
  @IsOptional()
  @ValidateNested()
  @Type(() => CriarMatriculaBlocoDto)
  matricula?: CriarMatriculaBlocoDto;
}

export class AtualizarEstudanteDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) nomeCompleto?: string;
  @IsOptional() @Matches(DATA_REGEX) dataNascimento?: string;
  @IsOptional() @IsIn(['M', 'F']) genero?: 'M' | 'F';
  @IsOptional() @IsIn(ESTADOS_CIVIS) estadoCivil?: string;
  @IsOptional() @IsString() @MaxLength(60) nacionalidade?: string;
  @IsOptional() @IsString() @MaxLength(100) naturalidade?: string;
  @IsOptional() @IsIn(DOC_TIPOS) docTipo?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(40) docNumero?: string;
  @IsOptional() @Matches(DATA_REGEX) docValidade?: string;
  @IsOptional() @IsString() @MaxLength(30) nif?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
  @IsOptional() @IsString() @MaxLength(30) telefoneAlternativo?: string;
  @IsOptional() @IsString() @MaxLength(300) endereco?: string;
  @IsOptional() @IsString() @MaxLength(80) provincia?: string;
  @IsOptional() @IsString() @MaxLength(80) municipio?: string;
  @IsOptional() @IsString() @MaxLength(100) bairro?: string;
  @IsOptional() @IsString() @MaxLength(200) nomePai?: string;
  @IsOptional() @IsString() @MaxLength(200) nomeMae?: string;
  @IsOptional() @IsString() @MaxLength(200) contactoEmergenciaNome?: string;
  @IsOptional() @IsString() @MaxLength(30) contactoEmergenciaTelefone?: string;
  @IsOptional() @IsString() observacoes?: string;
}

export class EstadoEstudanteDto {
  @IsIn(ESTADOS_ESTUDANTE) estado!:
    'ATIVO' | 'INATIVO' | 'CONCLUIDO' | 'DESISTENTE';
}
