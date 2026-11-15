import { Concessao } from '../../modules/acesso/resolver-permissoes';

export interface MetaPaginacao {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export function metaPaginacao(
  page: number,
  limit: number,
  total: number,
): MetaPaginacao {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}

export function filtroFilial(
  params: unknown[],
  concessao: Concessao | undefined,
  coluna: string,
): string {
  if (!concessao || concessao.escopo === 'ESCOLA') return '';
  if (concessao.escopo !== 'FILIAL') return '';
  const filiais = concessao.filiais ?? [];
  if (!filiais.length) return ' AND 1=0';
  params.push(filiais);
  return ` AND ${coluna} = ANY($${params.length})`;
}

export function filtroProprio(
  params: unknown[],
  concessao: Concessao | undefined,
  sqlProprio: (indice: number) => string,
  valor: unknown,
): string {
  if (concessao?.escopo !== 'PROPRIO') return '';
  params.push(valor);
  return ` AND ${sqlProprio(params.length)}`;
}
