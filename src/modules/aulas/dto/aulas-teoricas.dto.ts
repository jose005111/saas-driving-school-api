import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

const estadosAula = ['AGENDADA', 'REALIZADA', 'CANCELADA'] as const;
const estadosPresenca = ['PRESENTE', 'FALTA', 'JUSTIFICADA', 'ATRASO'] as const;
const data = /^\d{4}-\d{2}-\d{2}$/;
const hora = /^([01]\d|2[0-3]):[0-5]\d$/;

export class AulasTeoricasQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsUUID() turmaId?: string;
  @IsOptional() @IsUUID() instrutorId?: string;
  @IsOptional() @Matches(data) de?: string;
  @IsOptional() @Matches(data) ate?: string;
  @IsOptional() @IsIn(estadosAula) estado?: string;
}

export class CriarAulaTeoricaDto {
  @IsUUID() turmaId!: string;
  @IsUUID() instrutorId!: string;
  @IsOptional() @IsUUID() moduloId?: string;
  @Matches(data) data!: string;
  @Matches(hora) horaInicio!: string;
  @Matches(hora) horaFim!: string;
  @IsOptional() @IsString() @MaxLength(200) tema?: string;
  @IsOptional() @IsString() @MaxLength(100) sala?: string;
  @IsOptional() @IsString() observacoes?: string;
}

export class AtualizarAulaTeoricaDto {
  @IsOptional() @IsUUID() instrutorId?: string;
  @IsOptional() @IsUUID() moduloId?: string;
  @IsOptional() @Matches(data) data?: string;
  @IsOptional() @Matches(hora) horaInicio?: string;
  @IsOptional() @Matches(hora) horaFim?: string;
  @IsOptional() @IsString() @MaxLength(200) tema?: string;
  @IsOptional() @IsString() @MaxLength(100) sala?: string;
  @IsOptional() @IsString() observacoes?: string;
}

export class CancelarAulaTeoricaDto {
  @IsString() @MaxLength(300) motivo!: string;
}

export class PresencaDto {
  @IsUUID() matriculaId!: string;
  @IsIn(estadosPresenca) estado!: string;
  @IsOptional() @IsString() @MaxLength(300) observacao?: string;
}

export class RegistarPresencasDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => PresencaDto)
  presencas!: PresencaDto[];
}
