import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { hash } from 'bcrypt';
import { randomBytes } from 'node:crypto';
import {
  AtualizarPlanoDto,
  DefinirSubscricaoDto,
  PlanoDto,
  ProvisionarEscolaDto,
  EscolasQueryDto,
  PlanosQueryDto,
} from './dto/plataforma.dto';

@Injectable()
export class PlataformaService {
  constructor(private readonly db: DataSource) {}
  private async audit(
    manager: import('typeorm').EntityManager,
    actor: string,
    acao: string,
    entidade: string,
    id: string,
    dados: object,
  ) {
    await manager.query(
      `INSERT INTO auditoria (utilizador_id,acao,entidade,entidade_id,dados_depois)
      VALUES ($1,$2,$3,$4,$5)`,
      [actor, acao, entidade, id, JSON.stringify(dados)],
    );
  }
  async escolas(q: EscolasQueryDto) {
    const params: unknown[] = [];
    let where = 'eliminado_em IS NULL';
    if (q.search?.trim()) {
      params.push(`%${q.search.trim().replace(/[\\%_]/g, '\\$&')}%`);
      where += ` AND (nome ILIKE $${params.length} ESCAPE '\\' OR slug ILIKE $${params.length} ESCAPE '\\')`;
    }
    if (q.estado) {
      params.push(q.estado);
      where += ` AND estado=$${params.length}`;
    }
    const [rows, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT id,nome,slug,estado,criado_em AS "criadoEm" FROM escola
        WHERE ${where} ORDER BY criado_em DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM escola WHERE ${where}`,
        params,
      ),
    ]);
    const total = Number(count[0].total);
    return {
      data: rows,
      meta: {
        page: q.page,
        limit: q.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / q.limit)),
        hasNext: q.page * q.limit < total,
        hasPrev: q.page > 1,
      },
    };
  }
  async escola(id: string) {
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT e.id,e.nome,e.slug,e.estado,e.nif,e.email,e.criado_em AS "criadoEm",
              s.id AS "subscricaoId",s.estado AS "subscricaoEstado",p.codigo AS "planoCodigo"
       FROM escola e LEFT JOIN subscricao s ON s.escola_id=e.id AND s.estado IN ('TESTE','ATIVA','EM_ATRASO')
       LEFT JOIN plano p ON p.id=s.plano_id WHERE e.id=$1 AND e.eliminado_em IS NULL`,
      [id],
    );
    if (!rows.length) throw new NotFoundException();
    return rows[0];
  }
  async provisionar(dto: ProvisionarEscolaDto, actor: string) {
    const senha = `A!${randomBytes(16).toString('base64url').slice(0, 14)}`;
    const senhaHash = await hash(senha, 12);
    const result = await this.db.transaction(async (manager) => {
      const school = await manager.query<{ id: string }[]>(
        `INSERT INTO escola (nome,slug,nif,email) VALUES ($1,$2,$3,$4) RETURNING id`,
        [dto.nome, dto.slug, dto.nif ?? null, dto.email ?? null],
      );
      const id = school[0].id;
      await manager.query('SELECT fn_provisionar_escola($1)', [id]);
      const filial = await manager.query<{ id: string }[]>(
        `INSERT INTO filial (escola_id,codigo,nome,principal) VALUES ($1,$2,$3,true) RETURNING id`,
        [id, dto.filial.codigo, dto.filial.nome],
      );
      const admin = await manager.query<{ id: string }[]>(
        `INSERT INTO utilizador (escola_id,tipo,nome,email,senha_hash) VALUES ($1,'ESCOLA',$2,$3,$4) RETURNING id`,
        [
          id,
          dto.administrador.nome,
          dto.administrador.email.toLowerCase(),
          senhaHash,
        ],
      );
      const perfil = await manager.query<{ id: string }[]>(
        `SELECT id FROM perfil WHERE escola_id=$1 AND chave='ADMINISTRADOR'`,
        [id],
      );
      await manager.query(
        `INSERT INTO utilizador_perfil (utilizador_id,perfil_id,criado_por) VALUES ($1,$2,$3)`,
        [admin[0].id, perfil[0].id, actor],
      );
      await manager.query(
        `INSERT INTO utilizador_filial (utilizador_id,filial_id) VALUES ($1,$2)`,
        [admin[0].id, filial[0].id],
      );
      await manager.query(
        `INSERT INTO subscricao (escola_id,plano_id) SELECT $1,id FROM plano WHERE codigo='TESTE'`,
        [id],
      );
      await this.audit(
        manager,
        actor,
        'plataforma.escola_criada',
        'escola',
        id,
        { nome: dto.nome, slug: dto.slug },
      );
      return { id, filialId: filial[0].id, administradorId: admin[0].id };
    });
    return { ...result, senhaTemporaria: senha };
  }
  async estado(id: string, estado: string, actor: string) {
    return this.db.transaction(async (manager) => {
      const rows = await manager.query<{ id: string }[]>(
        `UPDATE escola SET estado=$2 WHERE id=$1 AND eliminado_em IS NULL RETURNING id`,
        [id, estado],
      );
      if (!rows.length) throw new NotFoundException();
      await this.audit(
        manager,
        actor,
        'plataforma.escola_estado',
        'escola',
        id,
        { estado },
      );
      return { id, estado };
    });
  }
  async planos(q: PlanosQueryDto) {
    const params: unknown[] = [];
    let where = '1=1';
    if (q.search?.trim()) {
      params.push(`%${q.search.trim().replace(/[\\%_]/g, '\\$&')}%`);
      where += ` AND (codigo ILIKE $${params.length} ESCAPE '\\' OR nome ILIKE $${params.length} ESCAPE '\\')`;
    }
    if (q.ativo !== undefined) {
      params.push(q.ativo === 'true');
      where += ` AND ativo=$${params.length}`;
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT id,codigo,nome,descricao,preco_mensal AS "precoMensal",ativo FROM plano WHERE ${where} ORDER BY criado_em DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM plano WHERE ${where}`,
        params,
      ),
    ]);
    const total = Number(count[0].total);
    return {
      data,
      meta: {
        page: q.page,
        limit: q.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / q.limit)),
        hasNext: q.page * q.limit < total,
        hasPrev: q.page > 1,
      },
    };
  }
  async criarPlano(dto: PlanoDto, actor: string) {
    return this.db.transaction(async (manager) => {
      const rows = await manager.query<{ id: string }[]>(
        `INSERT INTO plano (codigo,nome,descricao,preco_mensal,limite_estudantes,limite_utilizadores,limite_filiais,ativo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [
          dto.codigo,
          dto.nome,
          dto.descricao ?? null,
          dto.precoMensal,
          dto.limiteEstudantes ?? null,
          dto.limiteUtilizadores ?? null,
          dto.limiteFiliais ?? null,
          dto.ativo ?? true,
        ],
      );
      await this.audit(
        manager,
        actor,
        'plataforma.plano_criado',
        'plano',
        rows[0].id,
        { codigo: dto.codigo },
      );
      return { id: rows[0].id, ...dto };
    });
  }
  async editarPlano(id: string, dto: AtualizarPlanoDto, actor: string) {
    return this.db.transaction(async (manager) => {
      const rows = await manager.query<{ id: string }[]>(
        `UPDATE plano SET nome=COALESCE($2,nome),descricao=COALESCE($3,descricao),
          preco_mensal=COALESCE($4,preco_mensal),ativo=COALESCE($5,ativo)
         WHERE id=$1 RETURNING id`,
        [
          id,
          dto.nome ?? null,
          dto.descricao ?? null,
          dto.precoMensal ?? null,
          dto.ativo ?? null,
        ],
      );
      if (!rows.length) throw new NotFoundException();
      await this.audit(
        manager,
        actor,
        'plataforma.plano_editado',
        'plano',
        id,
        dto,
      );
      return { id, ...dto };
    });
  }
  async subscricao(escolaId: string, dto: DefinirSubscricaoDto, actor: string) {
    return this.db.transaction(async (manager) => {
      const school = await manager.query<{ id: string }[]>(
        'SELECT id FROM escola WHERE id=$1 AND eliminado_em IS NULL',
        [escolaId],
      );
      const plan = await manager.query<{ id: string }[]>(
        'SELECT id FROM plano WHERE id=$1 AND ativo=true',
        [dto.planoId],
      );
      if (!school.length || !plan.length) throw new NotFoundException();
      await manager.query(
        `UPDATE subscricao SET estado='CANCELADA',fim=CURRENT_DATE
        WHERE escola_id=$1 AND estado IN ('TESTE','ATIVA','EM_ATRASO')`,
        [escolaId],
      );
      const rows = await manager.query<{ id: string }[]>(
        `INSERT INTO subscricao (escola_id,plano_id,estado) VALUES ($1,$2,$3) RETURNING id`,
        [escolaId, dto.planoId, dto.estado],
      );
      await this.audit(
        manager,
        actor,
        'plataforma.subscricao_definida',
        'subscricao',
        rows[0].id,
        dto,
      );
      return { id: rows[0].id, escolaId, ...dto };
    });
  }
}
