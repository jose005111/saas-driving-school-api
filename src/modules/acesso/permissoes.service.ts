import { Injectable, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PERMISSOES_CATALOGO } from './permissoes.catalogo';
import {
  Concessao,
  Escopo,
  Excecao,
  GrantPerfil,
  resolverPermissoes,
} from './resolver-permissoes';

interface GrantRow {
  codigo: string;
  escopo: Escopo;
  filial_perfil: string | null;
}
interface ExcecaoRow {
  codigo: string;
  efeito: 'ALLOW' | 'DENY';
  escopo: Escopo;
  expira_em: Date | null;
}

@Injectable()
export class PermissoesService implements OnModuleInit {
  private readonly cache = new Map<
    string,
    { ate: number; mapa: Map<string, Concessao> }
  >();
  constructor(private readonly db: DataSource) {}

  invalidate(utilizadorId?: string): void {
    if (!utilizadorId) {
      this.cache.clear();
      return;
    }
    for (const key of this.cache.keys())
      if (key.startsWith(`${utilizadorId}:`)) this.cache.delete(key);
  }

  async onModuleInit(): Promise<void> {
    for (const p of PERMISSOES_CATALOGO) {
      await this.db.query(
        `INSERT INTO permissao (codigo, modulo, descricao, sensivel) VALUES ($1,$2,$3,$4)
         ON CONFLICT (codigo) DO UPDATE SET modulo=EXCLUDED.modulo, descricao=EXCLUDED.descricao, sensivel=EXCLUDED.sensivel`,
        [p.codigo, p.modulo, p.descricao, p.sensivel],
      );
    }
  }

  async efetivas(
    utilizadorId: string,
    permVersion?: number,
  ): Promise<Map<string, Concessao>> {
    if (permVersion === undefined) {
      const rows = await this.db.query<{ perm_version: number }[]>(
        'SELECT perm_version FROM utilizador WHERE id=$1',
        [utilizadorId],
      );
      permVersion = rows[0]?.perm_version ?? 0;
    }
    const key = `${utilizadorId}:${permVersion}`;
    const cached = this.cache.get(key);
    if (cached && cached.ate > Date.now()) return new Map(cached.mapa);
    const grants = await this.db.query<GrantRow[]>(
      `SELECT p.codigo, pp.escopo, up.filial_id AS filial_perfil
       FROM utilizador_perfil up JOIN perfil pf ON pf.id=up.perfil_id AND pf.ativo=true AND pf.eliminado_em IS NULL
       JOIN perfil_permissao pp ON pp.perfil_id=pf.id JOIN permissao p ON p.id=pp.permissao_id
       WHERE up.utilizador_id=$1 AND pf.escola_id=(SELECT escola_id FROM utilizador WHERE id=$1)`,
      [utilizadorId],
    );
    const excecoes = await this.db.query<ExcecaoRow[]>(
      `SELECT p.codigo, up.efeito, up.escopo, up.expira_em
       FROM utilizador_permissao up JOIN permissao p ON p.id=up.permissao_id
       WHERE up.utilizador_id=$1`,
      [utilizadorId],
    );
    const filiais = await this.db.query<{ filial_id: string }[]>(
      `SELECT uf.filial_id FROM utilizador_filial uf JOIN filial f ON f.id=uf.filial_id
       WHERE uf.utilizador_id=$1 AND f.escola_id=(SELECT escola_id FROM utilizador WHERE id=$1)
         AND f.eliminado_em IS NULL`,
      [utilizadorId],
    );
    const admins = await this.db.query<{ filial_id: string | null }[]>(
      `SELECT up.filial_id FROM utilizador_perfil up JOIN perfil pf ON pf.id=up.perfil_id
       WHERE up.utilizador_id=$1 AND pf.chave='ADMINISTRADOR'
         AND pf.ativo=true AND pf.eliminado_em IS NULL
         AND pf.escola_id=(SELECT escola_id FROM utilizador WHERE id=$1) LIMIT 1`,
      [utilizadorId],
    );
    const todos: GrantPerfil[] = grants.map((g) => ({
      codigo: g.codigo,
      escopo: g.escopo,
      filialPerfil: g.filial_perfil,
    }));
    for (const admin of admins)
      for (const p of PERMISSOES_CATALOGO)
        todos.push({
          codigo: p.codigo,
          escopo: 'ESCOLA',
          filialPerfil: admin.filial_id,
        });
    const individuais: Excecao[] = excecoes.map((e) => ({
      codigo: e.codigo,
      efeito: e.efeito,
      escopo: e.escopo,
      expiraEm: e.expira_em,
    }));
    const mapa = resolverPermissoes({
      grants: todos,
      excecoes: individuais,
      filiaisUtilizador: filiais.map((f) => f.filial_id),
      agora: new Date(),
    });
    const now = Date.now();
    const proximaExpiracao = individuais
      .map((e) => e.expiraEm?.getTime() ?? Infinity)
      .filter((t) => t > now)
      .reduce((a, b) => Math.min(a, b), Infinity);
    this.cache.set(key, {
      ate: Math.min(now + 30_000, proximaExpiracao),
      mapa,
    });
    return new Map(mapa);
  }
}
