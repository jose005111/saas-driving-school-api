import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { metaPaginacao } from '../../common/db/consulta';
import {
  AtualizarTipoDocumentoDto,
  CriarTipoDocumentoDto,
  TiposDocumentoQueryDto,
} from './dto/anexos.dto';

type Actor = UtilizadorAutenticado;

@Injectable()
export class AnexosService {
  constructor(private readonly db: DataSource) {}

  private async audit(
    m: EntityManager,
    actor: Actor,
    acao: string,
    entidade: string,
    id: string,
    dados: object,
  ): Promise<void> {
    await m.query(
      `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,dados_depois)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [actor.escolaId, actor.id, acao, entidade, id, JSON.stringify(dados)],
    );
  }

  private normalizarCodigo(codigo: string): string {
    return codigo.trim().toUpperCase();
  }

  private async ownTipo(id: string, actor: Actor) {
    const rows = await this.db.query<{ id: string }[]>(
      'SELECT id FROM tipo_documento WHERE id=$1 AND escola_id=$2',
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
  }

  async tipos(q: TiposDocumentoQueryDto, actor: Actor) {
    const params: unknown[] = [actor.escolaId];
    let where = 'escola_id=$1';
    if (q.search) {
      params.push(`%${q.search}%`);
      where += ` AND (nome ILIKE $${params.length} OR codigo ILIKE $${params.length})`;
    }
    if (q.aplicaA) {
      params.push(q.aplicaA);
      where += ` AND aplica_a=$${params.length}`;
    }
    if (q.ativo !== undefined) {
      params.push(q.ativo === 'true');
      where += ` AND ativo=$${params.length}`;
    }
    for (const [coluna, valor] of [
      ['obrigatorio', q.obrigatorio],
      ['tem_validade', q.temValidade],
      ['sensivel', q.sensivel],
    ] as const) {
      if (valor !== undefined) {
        params.push(valor === 'true');
        where += ` AND ${coluna}=$${params.length}`;
      }
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT id,aplica_a AS "aplicaA",codigo,nome,obrigatorio,
                tem_validade AS "temValidade",sensivel,ativo,ordem,
                criado_em AS "criadoEm",atualizado_em AS "atualizadoEm"
         FROM tipo_documento WHERE ${where}
         ORDER BY aplica_a,ordem,nome LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM tipo_documento WHERE ${where}`,
        params,
      ),
    ]);
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  async tipo(id: string, actor: Actor) {
    await this.ownTipo(id, actor);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT id,aplica_a AS "aplicaA",codigo,nome,obrigatorio,
              tem_validade AS "temValidade",sensivel,ativo,ordem,
              criado_em AS "criadoEm",atualizado_em AS "atualizadoEm"
       FROM tipo_documento WHERE id=$1`,
      [id],
    );
    return rows[0];
  }

  async criar(dto: CriarTipoDocumentoDto, actor: Actor) {
    const id = await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO tipo_documento (escola_id,aplica_a,codigo,nome,obrigatorio,
           tem_validade,sensivel,ativo,ordem)
         VALUES ($1,$2,$3,$4,COALESCE($5,false),COALESCE($6,false),
           COALESCE($7,false),COALESCE($8,true),COALESCE($9,0)) RETURNING id`,
        [
          actor.escolaId,
          dto.aplicaA,
          this.normalizarCodigo(dto.codigo),
          dto.nome,
          dto.obrigatorio ?? null,
          dto.temValidade ?? null,
          dto.sensivel ?? null,
          dto.ativo ?? null,
          dto.ordem ?? null,
        ],
      );
      await this.audit(
        m,
        actor,
        'tipo_documento.criado',
        'tipo_documento',
        rows[0].id,
        dto,
      );
      return rows[0].id;
    });
    return this.tipo(id, actor);
  }

  async editar(id: string, dto: AtualizarTipoDocumentoDto, actor: Actor) {
    await this.ownTipo(id, actor);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE tipo_documento SET codigo=COALESCE($2,codigo),
           nome=COALESCE($3,nome),obrigatorio=COALESCE($4,obrigatorio),
           tem_validade=COALESCE($5,tem_validade),sensivel=COALESCE($6,sensivel),
           ativo=COALESCE($7,ativo),ordem=COALESCE($8,ordem)
         WHERE id=$1`,
        [
          id,
          dto.codigo ? this.normalizarCodigo(dto.codigo) : null,
          dto.nome ?? null,
          dto.obrigatorio ?? null,
          dto.temValidade ?? null,
          dto.sensivel ?? null,
          dto.ativo ?? null,
          dto.ordem ?? null,
        ],
      );
      await this.audit(
        m,
        actor,
        'tipo_documento.editado',
        'tipo_documento',
        id,
        dto,
      );
    });
    return this.tipo(id, actor);
  }
}
