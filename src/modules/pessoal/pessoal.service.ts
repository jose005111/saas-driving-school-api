import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { Concessao } from '../acesso/resolver-permissoes';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import {
  filtroFilial,
  filtroProprio,
  metaPaginacao,
} from '../../common/db/consulta';
import { STORAGE_PORT } from '../../infra/storage/storage.port';
import type { StoragePort } from '../../infra/storage/storage.port';
import {
  AtualizarFuncionarioDto,
  AtualizarInstrutorDto,
  CriarFuncionarioDto,
  CriarInstrutorDto,
  FuncionariosQueryDto,
  InstrutoresQueryDto,
} from './dto/pessoal.dto';

type Actor = UtilizadorAutenticado;

@Injectable()
export class PessoalService {
  constructor(
    private readonly db: DataSource,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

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

  private async fotoUrl(key: string | null): Promise<string | null> {
    return key ? this.storage.getSignedUrl(key, 3600) : null;
  }

  private async ownFilial(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string }[]>(
      'SELECT id FROM filial WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL',
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
  }

  private async ownUtilizador(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string }[]>(
      `SELECT id FROM utilizador WHERE id=$1 AND escola_id=$2 AND tipo='ESCOLA' AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
  }

  private async ownCategoria(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string }[]>(
      'SELECT id FROM categoria_carta WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL',
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
  }

  private normalizarDoc(doc: string): string {
    return doc.replace(/\s+/g, '').toUpperCase();
  }

  private async ownInstrutor(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<
      { id: string; filialId: string; utilizadorId: string | null }[]
    >(
      `SELECT id,filial_id AS "filialId",utilizador_id AS "utilizadorId"
       FROM instrutor WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    const row = rows[0];
    if (concessao)
      garantirEscopoEscrita(
        concessao,
        row.filialId,
        row.utilizadorId === actor.id,
      );
    return row;
  }

  private async ownFuncionario(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string; filialId: string }[]>(
      `SELECT id,filial_id AS "filialId" FROM funcionario
       WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    if (concessao) garantirEscopoEscrita(concessao, rows[0].filialId, false);
    return rows[0];
  }

  private async categoriasDe(instrutorId: string) {
    return this.db.query<Record<string, unknown>[]>(
      `SELECT c.id,c.codigo,c.nome FROM instrutor_categoria ic
       JOIN categoria_carta c ON c.id=ic.categoria_id AND c.eliminado_em IS NULL
       WHERE ic.instrutor_id=$1 ORDER BY c.nome`,
      [instrutorId],
    );
  }

  async instrutores(
    q: InstrutoresQueryDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    if (q.filialId) await this.ownFilial(q.filialId, actor);
    if (q.categoriaId) await this.ownCategoria(q.categoriaId, actor);
    const params: unknown[] = [actor.escolaId];
    let where = 'i.escola_id=$1 AND i.eliminado_em IS NULL';
    where += filtroFilial(params, concessao, 'i.filial_id');
    where += filtroProprio(
      params,
      concessao,
      (indice) => `i.utilizador_id=$${indice}`,
      actor.id,
    );
    if (q.search) {
      params.push(`%${q.search}%`);
      where += ` AND i.nome_completo ILIKE $${params.length}`;
    }
    if (q.funcao) {
      params.push(q.funcao);
      where += ` AND i.funcao=$${params.length}`;
    }
    if (q.filialId) {
      params.push(q.filialId);
      where += ` AND i.filial_id=$${params.length}`;
    }
    if (q.categoriaId) {
      params.push(q.categoriaId);
      where += ` AND EXISTS (SELECT 1 FROM instrutor_categoria ic WHERE ic.instrutor_id=i.id AND ic.categoria_id=$${params.length})`;
    }
    if (q.ativo !== undefined) {
      params.push(q.ativo === 'true');
      where += ` AND i.ativo=$${params.length}`;
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT i.id,i.filial_id AS "filialId",i.nome_completo AS "nomeCompleto",
                i.doc_tipo AS "docTipo",i.doc_numero AS "docNumero",i.telefone,
                i.email,i.funcao,i.ativo,i.foto_key AS "fotoKey",i.criado_em AS "criadoEm"
         FROM instrutor i WHERE ${where} ORDER BY i.nome_completo
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM instrutor i WHERE ${where}`,
        params,
      ),
    ]);
    const rows = await Promise.all(
      data.map(async ({ fotoKey, ...rest }) => ({
        ...rest,
        fotoUrl: await this.fotoUrl(fotoKey as string | null),
      })),
    );
    return {
      data: rows,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  async instrutor(id: string, actor: Actor, concessao?: Concessao) {
    await this.ownInstrutor(id, actor, concessao);
    const rows = await this.db.query<
      (Record<string, unknown> & { fotoKey: string | null })[]
    >(
      `SELECT id,filial_id AS "filialId",utilizador_id AS "utilizadorId",
              nome_completo AS "nomeCompleto",data_nascimento AS "dataNascimento",
              genero,doc_tipo AS "docTipo",doc_numero AS "docNumero",telefone,email,
              endereco,funcao,licenca_numero AS "licencaNumero",
              licenca_validade AS "licencaValidade",data_admissao AS "dataAdmissao",
              foto_key AS "fotoKey",observacoes,ativo,
              criado_em AS "criadoEm",atualizado_em AS "atualizadoEm"
       FROM instrutor WHERE id=$1`,
      [id],
    );
    const { fotoKey, ...rest } = rows[0];
    return {
      ...rest,
      fotoUrl: await this.fotoUrl(fotoKey),
      categorias: await this.categoriasDe(id),
    };
  }

  async criarInstrutor(
    dto: CriarInstrutorDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownFilial(dto.filialId, actor);
    if (concessao) garantirEscopoEscrita(concessao, dto.filialId, false);
    if (dto.utilizadorId) await this.ownUtilizador(dto.utilizadorId, actor);
    for (const categoriaId of dto.categoriaIds ?? [])
      await this.ownCategoria(categoriaId, actor);
    const id = await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO instrutor (escola_id,filial_id,utilizador_id,nome_completo,
           data_nascimento,genero,doc_tipo,doc_numero,telefone,email,endereco,
           funcao,licenca_numero,licenca_validade,data_admissao,observacoes,ativo)
         VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7,'BI'),$8,$9,$10,$11,
           COALESCE($12,'AMBOS'),$13,$14,$15,$16,$17) RETURNING id`,
        [
          actor.escolaId,
          dto.filialId,
          dto.utilizadorId ?? null,
          dto.nomeCompleto,
          dto.dataNascimento ?? null,
          dto.genero ?? null,
          dto.docTipo ?? null,
          this.normalizarDoc(dto.docNumero),
          dto.telefone ?? null,
          dto.email?.toLowerCase() ?? null,
          dto.endereco ?? null,
          dto.funcao ?? null,
          dto.licencaNumero ?? null,
          dto.licencaValidade ?? null,
          dto.dataAdmissao ?? null,
          dto.observacoes ?? null,
          dto.ativo ?? true,
        ],
      );
      for (const categoriaId of dto.categoriaIds ?? [])
        await m.query(
          'INSERT INTO instrutor_categoria (instrutor_id,categoria_id) VALUES ($1,$2)',
          [rows[0].id, categoriaId],
        );
      await this.audit(
        m,
        actor,
        'instrutor.criado',
        'instrutor',
        rows[0].id,
        dto,
      );
      return rows[0].id;
    });
    return this.instrutor(id, actor, concessao);
  }

  async editarInstrutor(
    id: string,
    dto: AtualizarInstrutorDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownInstrutor(id, actor, concessao);
    if (dto.utilizadorId) await this.ownUtilizador(dto.utilizadorId, actor);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE instrutor SET utilizador_id=COALESCE($2,utilizador_id),
           nome_completo=COALESCE($3,nome_completo),
           data_nascimento=COALESCE($4,data_nascimento),genero=COALESCE($5,genero),
           doc_tipo=COALESCE($6,doc_tipo),doc_numero=COALESCE($7,doc_numero),
           telefone=COALESCE($8,telefone),email=COALESCE($9,email),
           endereco=COALESCE($10,endereco),funcao=COALESCE($11,funcao),
           licenca_numero=COALESCE($12,licenca_numero),
           licenca_validade=COALESCE($13,licenca_validade),
           data_admissao=COALESCE($14,data_admissao),
           observacoes=COALESCE($15,observacoes),ativo=COALESCE($16,ativo)
         WHERE id=$1`,
        [
          id,
          dto.utilizadorId ?? null,
          dto.nomeCompleto ?? null,
          dto.dataNascimento ?? null,
          dto.genero ?? null,
          dto.docTipo ?? null,
          dto.docNumero ? this.normalizarDoc(dto.docNumero) : null,
          dto.telefone ?? null,
          dto.email?.toLowerCase() ?? null,
          dto.endereco ?? null,
          dto.funcao ?? null,
          dto.licencaNumero ?? null,
          dto.licencaValidade ?? null,
          dto.dataAdmissao ?? null,
          dto.observacoes ?? null,
          dto.ativo ?? null,
        ],
      );
      await this.audit(m, actor, 'instrutor.editado', 'instrutor', id, dto);
    });
    return this.instrutor(id, actor, concessao);
  }

  async estadoInstrutor(
    id: string,
    ativo: boolean,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownInstrutor(id, actor, concessao);
    await this.db.transaction(async (m) => {
      await m.query('UPDATE instrutor SET ativo=$2 WHERE id=$1', [id, ativo]);
      await this.audit(m, actor, 'instrutor.estado', 'instrutor', id, {
        ativo,
      });
    });
    return this.instrutor(id, actor, concessao);
  }

  async substituirCategorias(
    id: string,
    categoriaIds: string[],
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownInstrutor(id, actor, concessao);
    const unicos = [...new Set(categoriaIds)];
    for (const categoriaId of unicos)
      await this.ownCategoria(categoriaId, actor);
    await this.db.transaction(async (m) => {
      await m.query('DELETE FROM instrutor_categoria WHERE instrutor_id=$1', [
        id,
      ]);
      for (const categoriaId of unicos)
        await m.query(
          'INSERT INTO instrutor_categoria (instrutor_id,categoria_id) VALUES ($1,$2)',
          [id, categoriaId],
        );
      await this.audit(
        m,
        actor,
        'instrutor.categorias_alteradas',
        'instrutor',
        id,
        { categoriaIds: unicos },
      );
    });
    return this.instrutor(id, actor, concessao);
  }

  async funcionarios(
    q: FuncionariosQueryDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    if (q.filialId) await this.ownFilial(q.filialId, actor);
    const params: unknown[] = [actor.escolaId];
    let where = 'f.escola_id=$1 AND f.eliminado_em IS NULL';
    where += filtroFilial(params, concessao, 'f.filial_id');
    if (q.search) {
      params.push(`%${q.search}%`);
      where += ` AND f.nome_completo ILIKE $${params.length}`;
    }
    if (q.filialId) {
      params.push(q.filialId);
      where += ` AND f.filial_id=$${params.length}`;
    }
    if (q.ativo !== undefined) {
      params.push(q.ativo === 'true');
      where += ` AND f.ativo=$${params.length}`;
    }
    if (q.cargo?.trim()) {
      params.push(`%${q.cargo.trim().replace(/[\\%_]/g, '\\$&')}%`);
      where += ` AND f.cargo ILIKE $${params.length} ESCAPE '\\'`;
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT f.id,f.filial_id AS "filialId",f.nome_completo AS "nomeCompleto",
                f.cargo,f.doc_tipo AS "docTipo",f.doc_numero AS "docNumero",
                f.telefone,f.email,f.ativo,f.foto_key AS "fotoKey",f.criado_em AS "criadoEm"
         FROM funcionario f WHERE ${where} ORDER BY f.nome_completo
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM funcionario f WHERE ${where}`,
        params,
      ),
    ]);
    const rows = await Promise.all(
      data.map(async ({ fotoKey, ...rest }) => ({
        ...rest,
        fotoUrl: await this.fotoUrl(fotoKey as string | null),
      })),
    );
    return {
      data: rows,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  async funcionario(id: string, actor: Actor, concessao?: Concessao) {
    await this.ownFuncionario(id, actor, concessao);
    const rows = await this.db.query<
      (Record<string, unknown> & { fotoKey: string | null })[]
    >(
      `SELECT id,filial_id AS "filialId",utilizador_id AS "utilizadorId",
              nome_completo AS "nomeCompleto",cargo,doc_tipo AS "docTipo",
              doc_numero AS "docNumero",telefone,email,
              data_admissao AS "dataAdmissao",ativo,foto_key AS "fotoKey",
              criado_em AS "criadoEm",atualizado_em AS "atualizadoEm"
       FROM funcionario WHERE id=$1`,
      [id],
    );
    const { fotoKey, ...rest } = rows[0];
    return { ...rest, fotoUrl: await this.fotoUrl(fotoKey) };
  }

  async criarFuncionario(
    dto: CriarFuncionarioDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownFilial(dto.filialId, actor);
    if (concessao) garantirEscopoEscrita(concessao, dto.filialId, false);
    if (dto.utilizadorId) await this.ownUtilizador(dto.utilizadorId, actor);
    const id = await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO funcionario (escola_id,filial_id,utilizador_id,nome_completo,
           cargo,doc_tipo,doc_numero,telefone,email,data_admissao,ativo)
         VALUES ($1,$2,$3,$4,$5,COALESCE($6,'BI'),$7,$8,$9,$10,$11) RETURNING id`,
        [
          actor.escolaId,
          dto.filialId,
          dto.utilizadorId ?? null,
          dto.nomeCompleto,
          dto.cargo ?? null,
          dto.docTipo ?? null,
          this.normalizarDoc(dto.docNumero),
          dto.telefone ?? null,
          dto.email?.toLowerCase() ?? null,
          dto.dataAdmissao ?? null,
          dto.ativo ?? true,
        ],
      );
      await this.audit(
        m,
        actor,
        'funcionario.criado',
        'funcionario',
        rows[0].id,
        dto,
      );
      return rows[0].id;
    });
    return this.funcionario(id, actor, concessao);
  }

  async editarFuncionario(
    id: string,
    dto: AtualizarFuncionarioDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownFuncionario(id, actor, concessao);
    if (dto.utilizadorId) await this.ownUtilizador(dto.utilizadorId, actor);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE funcionario SET utilizador_id=COALESCE($2,utilizador_id),
           nome_completo=COALESCE($3,nome_completo),cargo=COALESCE($4,cargo),
           doc_tipo=COALESCE($5,doc_tipo),doc_numero=COALESCE($6,doc_numero),
           telefone=COALESCE($7,telefone),email=COALESCE($8,email),
           data_admissao=COALESCE($9,data_admissao),ativo=COALESCE($10,ativo)
         WHERE id=$1`,
        [
          id,
          dto.utilizadorId ?? null,
          dto.nomeCompleto ?? null,
          dto.cargo ?? null,
          dto.docTipo ?? null,
          dto.docNumero ? this.normalizarDoc(dto.docNumero) : null,
          dto.telefone ?? null,
          dto.email?.toLowerCase() ?? null,
          dto.dataAdmissao ?? null,
          dto.ativo ?? null,
        ],
      );
      await this.audit(m, actor, 'funcionario.editado', 'funcionario', id, dto);
    });
    return this.funcionario(id, actor, concessao);
  }

  async estadoFuncionario(
    id: string,
    ativo: boolean,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownFuncionario(id, actor, concessao);
    await this.db.transaction(async (m) => {
      await m.query('UPDATE funcionario SET ativo=$2 WHERE id=$1', [id, ativo]);
      await this.audit(m, actor, 'funcionario.estado', 'funcionario', id, {
        ativo,
      });
    });
    return this.funcionario(id, actor, concessao);
  }
}
