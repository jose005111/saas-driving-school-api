import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

const tipos = ['TEORICO', 'PRATICO'] as const;
const estadosSessao = ['AGENDADA', 'REALIZADA', 'CANCELADA'] as const;
const data = /^\d{4}-\d{2}-\d{2}$/;
const hora = /^([01]\d|2[0-3]):[0-5]\d$/;

export class SessoesQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsIn(tipos) tipo?: string;
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsUUID() filialId?: string;
  @IsOptional() @Matches(data) de?: string;
  @IsOptional() @Matches(data) ate?: string;
  @IsOptional() @IsIn(estadosSessao) estado?: string;
}

export class CriarSessaoDto {
  @IsUUID() categoriaId!: string;
  @IsOptional() @IsUUID() filialId?: string;
  @IsIn(tipos) tipo!: 'TEORICO' | 'PRATICO';
  @Matches(data) dataExame!: string;
  @IsOptional() @Matches(hora) hora?: string;
  @IsOptional() @IsString() @MaxLength(200) local?: string;
  @IsOptional() @IsString() @MaxLength(150) entidadeExaminadora?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(32767) vagas?: number;
  @IsOptional() @IsString() observacoes?: string;
}

export class EditarSessaoDto extends PartialType(CriarSessaoDto) {
  @IsOptional() @IsIn(['REALIZADA']) estado?: 'REALIZADA';
}

export class CancelarSessaoDto {
  @IsString() @IsNotEmpty() @MaxLength(300) motivo!: string;
}

export class InscricoesQueryDto extends PaginacaoQueryDto {}

export class InscreverExameDto {
  @IsUUID() matriculaId!: string;
  @IsOptional() @IsBoolean() forcar?: boolean;
}

export class ResultadoExameDto {
  @IsIn(['INSCRITO', 'PRESENTE', 'FALTOU']) estado!:
    'INSCRITO' | 'PRESENTE' | 'FALTOU';
  @IsOptional() @IsIn(['PENDENTE', 'APROVADO', 'REPROVADO']) resultado?:
    'PENDENTE' | 'APROVADO' | 'REPROVADO';
  @IsOptional() @Matches(/^\d{1,3}(\.\d{1,2})?$/) nota?: string | null;
  @IsOptional() @IsString() @MaxLength(400) observacoes?: string;
}
