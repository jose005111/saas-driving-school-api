export type Escopo = 'ESCOLA' | 'FILIAL' | 'PROPRIO';
export interface Concessao {
  codigo: string;
  escopo: Escopo;
  filiais: string[] | null;
}
export interface GrantPerfil {
  codigo: string;
  escopo: Escopo;
  filialPerfil: string | null;
}
export interface Excecao {
  codigo: string;
  efeito: 'ALLOW' | 'DENY';
  escopo: Escopo;
  expiraEm: Date | null;
}
const largura: Record<Escopo, number> = { PROPRIO: 1, FILIAL: 2, ESCOLA: 3 };

export function resolverPermissoes(p: {
  grants: GrantPerfil[];
  excecoes: Excecao[];
  filiaisUtilizador: string[];
  agora: Date;
}): Map<string, Concessao> {
  const out = new Map<string, Concessao>();
  const juntar = (
    codigo: string,
    escopo: Escopo,
    filialPerfil: string | null,
  ) => {
    const efetivo: Escopo =
      escopo === 'ESCOLA' && filialPerfil ? 'FILIAL' : escopo;
    const filiais =
      efetivo === 'ESCOLA'
        ? null
        : efetivo === 'FILIAL'
          ? filialPerfil
            ? [filialPerfil]
            : [...p.filiaisUtilizador]
          : [];
    const atual = out.get(codigo);
    if (!atual) {
      out.set(codigo, { codigo, escopo: efetivo, filiais });
    } else if (largura[efetivo] > largura[atual.escopo]) {
      out.set(codigo, { codigo, escopo: efetivo, filiais });
    } else if (efetivo === 'FILIAL' && atual.escopo === 'FILIAL') {
      atual.filiais = [
        ...new Set([...(atual.filiais ?? []), ...(filiais ?? [])]),
      ];
    }
  };
  for (const grant of p.grants)
    juntar(grant.codigo, grant.escopo, grant.filialPerfil);
  for (const excecao of p.excecoes) {
    if (
      excecao.efeito === 'ALLOW' &&
      (!excecao.expiraEm || excecao.expiraEm > p.agora)
    )
      juntar(excecao.codigo, excecao.escopo, null);
  }
  for (const excecao of p.excecoes) {
    if (
      excecao.efeito === 'DENY' &&
      (!excecao.expiraEm || excecao.expiraEm > p.agora)
    )
      out.delete(excecao.codigo);
  }
  return out;
}
