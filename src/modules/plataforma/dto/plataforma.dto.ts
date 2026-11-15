import { Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
  IsInt,
  Min,
  IsBoolean,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

export class EscolasQueryDto extends PaginacaoQueryDto {
  @IsOptional()
  @IsIn(['PENDENTE', 'ATIVA', 'SUSPENSA', 'CANCELADA'])
  estado?: string;
}
export class PlanosQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsIn(['true', 'false']) ativo?: string;
}

class FilialInicialDto {
  @IsString() @MinLength(1) @MaxLength(20) codigo!: string;
  @IsString() @MinLength(1) @MaxLength(150) nome!: string;
}
class AdministradorInicialDto {
  @IsString() @MinLength(1) @MaxLength(200) nome!: string;
  @IsEmail() email!: string;
}
export class ProvisionarEscolaDto {
  @IsString() @MinLength(1) @MaxLength(200) nome!: string;
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/) slug!: string;
  @IsOptional() @IsString() nif?: string;
  @IsOptional() @IsEmail() email?: string;
  @ValidateNested() @Type(() => FilialInicialDto) filial!: FilialInicialDto;
  @ValidateNested()
  @Type(() => AdministradorInicialDto)
  administrador!: AdministradorInicialDto;
}
export class EstadoEscolaDto {
  @IsIn(['PENDENTE', 'ATIVA', 'SUSPENSA', 'CANCELADA']) estado!: string;
}
export class PlanoDto {
  @IsString() @MinLength(1) @MaxLength(30) codigo!: string;
  @IsString() @MinLength(1) @MaxLength(100) nome!: string;
  @IsOptional() @IsString() @MaxLength(300) descricao?: string;
  @Matches(/^\d+(\.\d{2})$/) precoMensal!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) limiteEstudantes?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limiteUtilizadores?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) limiteFiliais?: number;
  @IsOptional() @IsBoolean() ativo?: boolean;
}
export class AtualizarPlanoDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) nome?: string;
  @IsOptional() @IsString() @MaxLength(300) descricao?: string;
  @IsOptional() @Matches(/^\d+(\.\d{2})$/) precoMensal?: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
}
export class DefinirSubscricaoDto {
  @IsUUID() planoId!: string;
  @IsIn(['TESTE', 'ATIVA', 'EM_ATRASO', 'CANCELADA']) estado!: string;
}
