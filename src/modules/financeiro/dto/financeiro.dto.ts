import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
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
  ValidateNested,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../../common/dto/paginacao-query.dto';

const data = /^\d{4}-\d{2}-\d{2}$/;
const dinheiro = /^\d{1,12}(\.\d{1,2})?$/;
const tipos = [
  'PACOTE',
  'TAXA_EXAME',
  'AULA_EXTRA',
  'MATERIAL',
  'SEGUNDA_VIA',
  'OUTRO',
];
const metodos = [
  'NUMERARIO',
  'TPA',
  'MULTICAIXA_EXPRESS',
  'TRANSFERENCIA',
  'DEPOSITO',
  'REFERENCIA',
  'OUTRO',
];
const categorias = [
  'COMBUSTIVEL',
  'MANUTENCAO',
  'SALARIOS',
  'RENDA',
  'IMPOSTOS',
  'MATERIAL',
  'OUTRA',
];

export class CobrancasQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsUUID() estudanteId?: string;
  @IsOptional() @IsUUID() matriculaId?: string;
  @IsOptional() @IsUUID() filialId?: string;
  @IsOptional() @IsIn(tipos) tipo?: string;
  @IsOptional()
  @IsIn(['ANULADA', 'PAGA', 'EM_ATRASO', 'PARCIAL', 'PENDENTE'])
  situacao?: string;
  @IsOptional() @Matches(data) vencimentoDe?: string;
  @IsOptional() @Matches(data) vencimentoAte?: string;
}
export class CriarCobrancaDto {
  @IsUUID() matriculaId!: string;
  @IsUUID() servicoId!: string;
  @Matches(data) dataVencimento!: string;
}
export class ServicosQueryDto extends PaginacaoQueryDto {
  @IsOptional()
  @IsIn(['TAXA_EXAME', 'AULA_EXTRA', 'MATERIAL', 'SEGUNDA_VIA', 'OUTRO'])
  tipo?: string;
  @IsOptional() @IsIn(['true', 'false']) ativo?: string;
}
export class CriarServicoDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]*$/)
  codigo!: string;
  @IsString() @IsNotEmpty() @MaxLength(150) nome!: string;
  @IsIn(['TAXA_EXAME', 'AULA_EXTRA', 'MATERIAL', 'SEGUNDA_VIA', 'OUTRO'])
  tipo!: string;
  @Matches(dinheiro) valor!: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
  @IsOptional() @IsBoolean() cobrarNaMatricula?: boolean;
}
export class EditarServicoDto extends PartialType(CriarServicoDto) {}
export class RelatorioAnualQueryDto {
  @Type(() => Number) @IsInt() @Min(2000) @Max(2100) ano!: number;
  @IsOptional() @IsUUID() filialId?: string;
}
export class AnularDto {
  @IsString() @IsNotEmpty() @MaxLength(300) motivo!: string;
}
export class PagamentosQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsUUID() estudanteId?: string;
  @IsOptional() @IsUUID() filialId?: string;
  @IsOptional() @IsIn(metodos) metodo?: string;
  @IsOptional() @IsIn(['CONFIRMADO', 'ANULADO']) estado?: string;
  @IsOptional() @Matches(data) de?: string;
  @IsOptional() @Matches(data) ate?: string;
}
export class AlocacaoDto {
  @IsUUID() cobrancaId!: string;
  @Matches(dinheiro) valor!: string;
}
export class RegistarPagamentoDto {
  @IsUUID() estudanteId!: string;
  @IsUUID() filialId!: string;
  @Matches(dinheiro) valorTotal!: string;
  @IsIn(metodos) metodo!: string;
  @IsOptional() @IsString() @MaxLength(100) referenciaExterna?: string;
  @IsOptional() @IsBoolean() alocarAutomaticamente?: boolean;
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AlocacaoDto)
  alocacoes?: AlocacaoDto[];
  @IsOptional() @IsString() @MaxLength(400) observacoes?: string;
}
export class DespesasQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsUUID() filialId?: string;
  @IsOptional() @IsUUID() veiculoId?: string;
  @IsOptional() @IsIn(categorias) categoria?: string;
  @IsOptional() @Matches(data) de?: string;
  @IsOptional() @Matches(data) ate?: string;
}
export class CriarDespesaDto {
  @IsUUID() filialId!: string;
  @IsOptional() @IsUUID() veiculoId?: string;
  @IsIn(categorias) categoria!: string;
  @IsString() @IsNotEmpty() @MaxLength(250) descricao!: string;
  @Matches(dinheiro) valor!: string;
  @Matches(data) dataDespesa!: string;
  @IsOptional() @IsString() @MaxLength(150) fornecedor?: string;
}
export class EditarDespesaDto extends PartialType(CriarDespesaDto) {}
export class ResumoQueryDto {
  @IsOptional() @Matches(data) de?: string;
  @IsOptional() @Matches(data) ate?: string;
  @IsOptional() @IsUUID() filialId?: string;
}
