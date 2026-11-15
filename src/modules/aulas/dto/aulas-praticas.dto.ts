import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

const instante =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

export class AulasPraticasQueryDto extends PaginacaoQueryDto {
  @IsOptional() @Matches(instante) de?: string;
  @IsOptional() @Matches(instante) ate?: string;
  @IsOptional() @IsUUID() instrutorId?: string;
  @IsOptional() @IsUUID() veiculoId?: string;
  @IsOptional() @IsUUID() matriculaId?: string;
  @IsOptional() @IsUUID() estudanteId?: string;
  @IsOptional() @IsUUID() filialId?: string;
  @IsOptional()
  @IsIn(['AGENDADA', 'REALIZADA', 'CANCELADA', 'FALTOU'])
  estado?: string;
}
export class DisponibilidadeQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) data!: string;
  @IsUUID() categoriaId!: string;
  @IsOptional() @IsUUID() instrutorId?: string;
  @IsOptional() @IsUUID() veiculoId?: string;
  @IsOptional() @IsUUID() filialId?: string;
}
export class AgendarAulaPraticaDto {
  @IsUUID() matriculaId!: string;
  @IsUUID() instrutorId!: string;
  @IsUUID() veiculoId!: string;
  @Matches(instante) inicio!: string;
  @IsOptional() @Matches(instante) fim?: string;
  @IsOptional() @IsIn(['NORMAL', 'SIMULACRO_EXAME']) tipo?: string;
  @IsOptional() @IsString() @MaxLength(200) pontoPartida?: string;
}
export class RemarcarAulaPraticaDto {
  @Matches(instante) inicio!: string;
  @IsOptional() @Matches(instante) fim?: string;
  @IsOptional() @IsUUID() instrutorId?: string;
  @IsOptional() @IsUUID() veiculoId?: string;
}
export class CancelarAulaPraticaDto {
  @IsOptional() @IsString() @MaxLength(300) motivo?: string;
}
export class ConcluirAulaPraticaDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) kmInicial?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) kmFinal?: number;
  @IsOptional() @IsString() observacoes?: string;
}
