import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { Concessao } from '../acesso/resolver-permissoes';
import { PaginacaoQueryDto } from '../../common/dto/paginacao-query.dto';
import { AtualizarFilialDto, CriarFilialDto } from './dto/escolas.dto';

type Actor = UtilizadorAutenticado;

@Injectable()
export class FiliaisService {
  constructor(private readonly db: DataSource) {}

  private escolaId(actor: Actor): string {
    if (!actor.escolaId) throw new NotFoundException();
    return actor.escolaId;
  }

  private permitidas(concessao?: Concessao): string[] | null {
    if (!concessao || concessao.escopo === 'ESCOLA') return null;
    return concessao.filiais ?? [];
  }

  private async audit(
    m: EntityManager,
    actor: Actor,
    acao: string,
    id: string,
    dados: object,
  ): Promise<void> {
    await m.query(
      `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,dados_depois)
       VALUES ($1,$2,$3,'filial',$4,$5)`,
      [actor.escolaId, actor.id, acao, id, JSON.stringify(dados)],
    );
  }

  private async own(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string; ativa: boolean }[]>(
      `SELECT id,ativa FROM filial WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    const permitidas = this.permitidas(concessao);
    if (permitidas && !permitidas.includes(id)) throw new NotFoundException();
    return rows[0];
  }

  async listar(
    q: PaginacaoQueryDto,
    actor: Actor,
    concessao?: Concessao,
    ativa?: boolean,
    principal?: boolean,
    provincia?: string,
    municipio?: string,
  ) {
    const params: unknown[] = [actor.escolaId];
    let where = 'f.escola_id=$1 AND f.eliminado_em IS NULL';
    const permitidas = this.permitidas(concessao);
    if (permitidas) {
      params.push(permitidas);
      where += ` AND f.id = ANY($${params.length})`;
    }
    if (q.search) {
      params.push(`%${q.search}%`);
      where += ` AND (f.nome ILIKE $${params.length} OR f.codigo ILIKE $${params.length})`;
    }
    if (ativa !== undefined) {
      params.push(ativa);
      where += ` AND f.ativa=$${params.length}`;
    }
    if (principal !== undefined) {
      params.push(principal);
      where += ` AND f.principal=$${params.length}`;
    }
    for (const [coluna, valor] of [
      ['provincia', provincia],
      ['municipio', municipio],
    ] as const) {
      if (valor?.trim()) {
        params.push(`%${valor.trim().replace(/[\\%_]/g, '\\$&')}%`);
        where += ` AND f.${coluna} ILIKE $${params.length} ESCAPE '\\'`;
      }
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT f.id,f.codigo,f.nome,f.endereco,f.provincia,f.municipio,f.telefone,
                f.email,f.principal,f.ativa,f.criado_em AS "criadoEm"
         FROM filial f WHERE ${where}
         ORDER BY f.principal DESC,f.nome LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM filial f WHERE ${where}`,
        params,
      ),
    ]);
    const total = Number(count[0].total);
    const totalPages = Math.max(1, Math.ceil(total / q.limit));
    return {
      data,
      meta: {
        page: q.page,
        limit: q.limit,
        total,
        totalPages,
        hasNext: q.page < totalPages,
        hasPrev: q.page > 1,
      },
    };
  }

  async criar(dto: CriarFilialDto, actor: Actor) {
    const escolaId = this.escolaId(actor);
    return this.db.transaction(async (m) => {
      if (dto.principal)
        await m.query(
          'UPDATE filial SET principal=false WHERE escola_id=$1 AND principal AND eliminado_em IS NULL',
          [escolaId],
        );
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO filial (escola_id,codigo,nome,endereco,provincia,municipio,telefone,email,principal,ativa)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [
          escolaId,
          dto.codigo,
          dto.nome,
          dto.endereco ?? null,
          dto.provincia ?? null,
          dto.municipio ?? null,
          dto.telefone ?? null,
          dto.email?.toLowerCase() ?? null,
          dto.principal ?? false,
          dto.ativa ?? true,
        ],
      );
      await this.audit(m, actor, 'filial.criada', rows[0].id, dto);
      return this.obter(rows[0].id, actor);
    });
  }

  async obter(id: string, actor: Actor, concessao?: Concessao) {
    await this.own(id, actor, concessao);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT id,codigo,nome,endereco,provincia,municipio,telefone,email,
              principal,ativa,criado_em AS "criadoEm"
       FROM filial WHERE id=$1`,
      [id],
    );
    return rows[0];
  }

  async atualizar(
    id: string,
    dto: AtualizarFilialDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.own(id, actor, concessao);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE filial SET codigo=COALESCE($2,codigo),nome=COALESCE($3,nome),
           endereco=COALESCE($4,endereco),provincia=COALESCE($5,provincia),
           municipio=COALESCE($6,municipio),telefone=COALESCE($7,telefone),
           email=COALESCE($8,email)
         WHERE id=$1 AND eliminado_em IS NULL`,
        [
          id,
          dto.codigo ?? null,
          dto.nome ?? null,
          dto.endereco ?? null,
          dto.provincia ?? null,
          dto.municipio ?? null,
          dto.telefone ?? null,
          dto.email?.toLowerCase() ?? null,
        ],
      );
      await this.audit(m, actor, 'filial.editada', id, dto);
    });
    return this.obter(id, actor, concessao);
  }

  async estado(
    id: string,
    ativa: boolean,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.own(id, actor, concessao);
    await this.db.transaction(async (m) => {
      if (!ativa) {
        const principal = await m.query<{ principal: boolean }[]>(
          'SELECT principal FROM filial WHERE id=$1',
          [id],
        );
        if (principal[0]?.principal)
          throw new ConflictException({
            codigo: 'FILIAL_PRINCIPAL_ATIVA',
            message: 'A filial principal não pode ser desativada',
          });
      }
      await m.query('UPDATE filial SET ativa=$2 WHERE id=$1', [id, ativa]);
      await this.audit(m, actor, 'filial.estado', id, { ativa });
    });
    return this.obter(id, actor, concessao);
  }
}
