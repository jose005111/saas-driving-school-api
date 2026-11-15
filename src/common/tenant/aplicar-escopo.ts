import { NotFoundException } from '@nestjs/common';
import { SelectQueryBuilder } from 'typeorm';
import { Concessao } from '../../modules/acesso/resolver-permissoes';

export function aplicarEscopo<T extends object>(
  qb: SelectQueryBuilder<T>,
  alias: string,
  concessao: Concessao,
  resolvedorProprio: (query: SelectQueryBuilder<T>) => void,
): SelectQueryBuilder<T> {
  if (concessao.escopo === 'FILIAL') {
    if (!concessao.filiais?.length) qb.andWhere('1=0');
    else
      qb.andWhere(`${alias}.filialId IN (:...filiaisPermitidas)`, {
        filiaisPermitidas: concessao.filiais,
      });
  } else if (concessao.escopo === 'PROPRIO') resolvedorProprio(qb);
  return qb;
}

export function garantirEscopoEscrita(
  concessao: Concessao,
  filialId: string,
  proprio: boolean,
): void {
  if (concessao.escopo === 'ESCOLA') return;
  if (concessao.escopo === 'FILIAL' && concessao.filiais?.includes(filialId))
    return;
  if (concessao.escopo === 'PROPRIO' && proprio) return;
  throw new NotFoundException('Registo não encontrado');
}
