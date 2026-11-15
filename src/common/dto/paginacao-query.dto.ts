import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class PaginacaoQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @IsOptional() @IsString() ordenar?: string;
  @IsOptional() @IsIn(['asc', 'desc']) ordem: 'asc' | 'desc' = 'asc';
  @IsOptional() @IsString() search?: string;
}
export async function paginar<T>(
  query: {
    getManyAndCount(): Promise<[T[], number]>;
    skip(value: number): unknown;
    take(value: number): unknown;
  },
  params: PaginacaoQueryDto,
) {
  query.skip((params.page - 1) * params.limit);
  query.take(params.limit);
  const [dados, total] = await query.getManyAndCount();
  const totalPages = Math.max(1, Math.ceil(total / params.limit));
  return {
    data: dados,
    meta: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages,
      hasNext: params.page < totalPages,
      hasPrev: params.page > 1,
    },
  };
}
