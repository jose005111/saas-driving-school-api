import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
  IsDateString,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

export class UtilizadoresQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsIn(['true', 'false']) ativo?: string;
  @IsOptional() @IsUUID() perfilId?: string;
  @IsOptional() @IsUUID() filialId?: string;
}
export class PerfisQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsIn(['true', 'false']) ativo?: string;
  @IsOptional() @IsIn(['true', 'false']) eSistema?: string;
}
export class AuditoriaQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsUUID() utilizadorId?: string;
  @IsOptional() @IsString() entidade?: string;
  @IsOptional() @IsString() acao?: string;
  @IsOptional() @IsDateString() de?: string;
  @IsOptional() @IsDateString() ate?: string;
}

export class PerfilAtribuidoDto {
  @IsUUID() perfilId!: string;
  @IsOptional() @IsUUID() filialId?: string;
}
export class PermissaoAtribuidaDto {
  @IsString() codigo!: string;
  @IsIn(['ESCOLA', 'FILIAL', 'PROPRIO']) escopo!:
    'ESCOLA' | 'FILIAL' | 'PROPRIO';
}
export class ExcecaoPermissaoDto extends PermissaoAtribuidaDto {
  @IsIn(['ALLOW', 'DENY']) efeito!: 'ALLOW' | 'DENY';
  @IsOptional() @IsString() @MaxLength(300) motivo?: string;
  @IsOptional() @IsDateString() expiraEm?: string;
}
export class CriarUtilizadorDto {
  @IsString() @MinLength(1) @MaxLength(200) nome!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PerfilAtribuidoDto)
  perfis!: PerfilAtribuidoDto[];
  @IsArray() @IsUUID('4', { each: true }) filiais!: string[];
}
export class EditarUtilizadorDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) nome?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(30) telefone?: string;
}
export class EstadoUtilizadorDto {
  @IsBoolean() ativo!: boolean;
}
export class SubstituirPerfisDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PerfilAtribuidoDto)
  perfis!: PerfilAtribuidoDto[];
}
export class SubstituirFiliaisDto {
  @IsArray() @IsUUID('4', { each: true }) filiais!: string[];
}
export class SubstituirExcecoesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExcecaoPermissaoDto)
  permissoes!: ExcecaoPermissaoDto[];
}
export class CriarPerfilDto {
  @IsString() @MinLength(1) @MaxLength(100) nome!: string;
  @IsOptional() @IsString() @MaxLength(300) descricao?: string;
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PermissaoAtribuidaDto)
  permissoes!: PermissaoAtribuidaDto[];
}
export class EditarPerfilDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) nome?: string;
  @IsOptional() @IsString() @MaxLength(300) descricao?: string;
}
export class SubstituirPermissoesPerfilDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PermissaoAtribuidaDto)
  permissoes!: PermissaoAtribuidaDto[];
}
