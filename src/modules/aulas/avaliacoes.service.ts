import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { filtroFilial, metaPaginacao } from '../../common/db/consulta';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { Concessao } from '../acesso/resolver-permissoes';
import {
  AtualizarAvaliacaoDto,
  AvaliacoesQueryDto,
  CriarAvaliacaoDto,
} from './dto/avaliacoes.dto';

type Actor = UtilizadorAutenticado;
type Db = DataSource | EntityManager;
export interface AvaliacaoRow {
  id: string;
  matriculaId: string;
  filialId: string;
  aulaPraticaId: string | null;
  moduloId: string | null;
  avaliadorId: string | null;
  tipo: string;
  dataAvaliacao: string;
  nota: string | null;
  notaMaxima: string;
  notaMinimaAprovacao: string | null;
  notaMaximaEscola: string | null;
  resultado: string | null;
  observacoes: string | null;
}
const campos = `a.id,a.matricula_id AS "matriculaId",m.codigo AS "matriculaCodigo",m.estudante_id AS "estudanteId",e.nome_completo AS "estudanteNome",m.filial_id AS "filialId",a.aula_pratica_id AS "aulaPraticaId",a.modulo_id AS "moduloId",a.avaliador_id AS "avaliadorId",i.nome_completo AS "avaliadorNome",a.tipo,a.data_avaliacao AS "dataAvaliacao",a.nota,a.nota_maxima AS "notaMaxima",(SELECT cfg.nota_minima_aprovacao FROM escola_configuracao cfg WHERE cfg.escola_id=a.escola_id) AS "notaMinimaAprovacao",(SELECT cfg.nota_maxima FROM escola_configuracao cfg WHERE cfg.escola_id=a.escola_id) AS "notaMaximaEscola",a.resultado,a.observacoes`;
const joins = `FROM avaliacao a JOIN matricula m ON m.id=a.matricula_id AND m.escola_id=a.escola_id JOIN estudante e ON e.id=m.estudante_id AND e.escola_id=a.escola_id LEFT JOIN instrutor i ON i.id=a.avaliador_id AND i.escola_id=a.escola_id`;

function validarData(valor: string) {
  const data = new Date(`${valor}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor)
    throw new UnprocessableEntityException('Data inválida');
}

@Injectable()
export class AvaliacoesService {
  constructor(private readonly db: DataSource) {}
  private escopo(params: unknown[], actor: Actor, concessao?: Concessao) {
    let sql = filtroFilial(params, concessao, 'm.filial_id');
    if (concessao?.escopo === 'PROPRIO') {
      params.push(actor.id);
      sql += ` AND i.utilizador_id=$${params.length}`;
    }
    return sql;
  }
  private async own(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    m: Db = this.db,
    lock = false,
  ) {
    const params: unknown[] = [id, actor.escolaId];
    const rows = await m.query<AvaliacaoRow[]>(
      `SELECT ${campos} ${joins} WHERE a.id=$1 AND a.escola_id=$2${this.escopo(params, actor, concessao)}${lock ? ' FOR UPDATE OF a' : ''}`,
      params,
    );
    if (!rows.length) throw new NotFoundException('Avaliação não encontrada');
    return rows[0];
  }
  private async audit(
    m: EntityManager,
    actor: Actor,
    acao: string,
    id: string,
    dados: object,
  ) {
    await m.query(
      `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,dados_depois) VALUES ($1,$2,$3,'avaliacao',$4,$5)`,
      [actor.escolaId, actor.id, acao, id, JSON.stringify(dados)],
    );
  }
  async listar(q: AvaliacoesQueryDto, actor: Actor, concessao?: Concessao) {
    if (q.de) validarData(q.de);
    if (q.ate) validarData(q.ate);
    if (q.de && q.ate && q.de > q.ate)
      throw new UnprocessableEntityException('Intervalo inválido');
    const params: unknown[] = [actor.escolaId];
    let where = `WHERE a.escola_id=$1${this.escopo(params, actor, concessao)}`;
    for (const [col, val, op] of [
      ['a.matricula_id', q.matriculaId, '='],
      ['m.estudante_id', q.estudanteId, '='],
      ['a.tipo', q.tipo, '='],
      ['a.data_avaliacao', q.de, '>='],
      ['a.data_avaliacao', q.ate, '<='],
    ] as const) {
      if (val === undefined) continue;
      params.push(val);
      where += ` AND ${col}${op}$${params.length}`;
    }
    const total = Number(
      (
        await this.db.query<{ total: string }[]>(
          `SELECT count(*) AS total ${joins} ${where}`,
          params,
        )
      )[0].total,
    );
    const data = await this.db.query<AvaliacaoRow[]>(
      `SELECT ${campos} ${joins} ${where} ORDER BY a.data_avaliacao DESC,a.id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, q.limit, (q.page - 1) * q.limit],
    );
    return { data, meta: metaPaginacao(q.page, q.limit, total) };
  }
  async detalhe(id: string, actor: Actor, concessao?: Concessao) {
    return this.own(id, actor, concessao);
  }

  private async referencias(
    m: Db,
    dto: CriarAvaliacaoDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    validarData(dto.dataAvaliacao);
    const mat = await m.query<
      { id: string; filialId: string; curriculoId: string }[]
    >(
      `SELECT id,filial_id AS "filialId",curriculo_id AS "curriculoId" FROM matricula WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [dto.matriculaId, actor.escolaId],
    );
    if (!mat.length) throw new NotFoundException('Matrícula não encontrada');
    let proprio = false;
    if (dto.avaliadorId) {
      const avaliador = await m.query<
        { id: string; utilizadorId: string | null }[]
      >(
        `SELECT id,utilizador_id AS "utilizadorId" FROM instrutor WHERE id=$1 AND escola_id=$2 AND ativo=true AND eliminado_em IS NULL`,
        [dto.avaliadorId, actor.escolaId],
      );
      if (!avaliador.length)
        throw new NotFoundException('Avaliador não encontrado');
      proprio = avaliador[0].utilizadorId === actor.id;
    }
    if (concessao) garantirEscopoEscrita(concessao, mat[0].filialId, proprio);
    if (dto.aulaPraticaId) {
      const aula = await m.query<{ id: string }[]>(
        `SELECT id FROM aula_pratica WHERE id=$1 AND escola_id=$2 AND matricula_id=$3 AND estado='REALIZADA'`,
        [dto.aulaPraticaId, actor.escolaId, dto.matriculaId],
      );
      if (!aula.length)
        throw new NotFoundException(
          'Aula prática concluída não encontrada para esta matrícula',
        );
    }
    if (dto.moduloId) {
      const modulo = await m.query<{ id: string }[]>(
        `SELECT id FROM curriculo_modulo WHERE id=$1 AND escola_id=$2 AND curriculo_id=$3`,
        [dto.moduloId, actor.escolaId, mat[0].curriculoId],
      );
      if (!modulo.length)
        throw new NotFoundException('Módulo não encontrado neste currículo');
    }
    const cfg = await m.query<
      { notaMaxima: string; notaMinimaAprovacao: string }[]
    >(
      `SELECT nota_maxima AS "notaMaxima",nota_minima_aprovacao AS "notaMinimaAprovacao" FROM escola_configuracao WHERE escola_id=$1`,
      [actor.escolaId],
    );
    if (!cfg.length)
      throw new UnprocessableEntityException(
        'Configure as notas da escola antes de registar avaliações',
      );
    const maxima = Number(cfg[0].notaMaxima);
    if (dto.nota != null && dto.nota > maxima)
      throw new UnprocessableEntityException('Nota superior à nota máxima');
    const resultado =
      dto.nota == null
        ? null
        : Math.round(dto.nota * 100) >=
            Math.round(Number(cfg[0].notaMinimaAprovacao) * 100)
          ? 'APTO'
          : 'NAO_APTO';
    return { maxima, resultado };
  }

  async criar(dto: CriarAvaliacaoDto, actor: Actor, concessao?: Concessao) {
    return this.db.transaction(async (m) => {
      const { maxima, resultado } = await this.referencias(
        m,
        dto,
        actor,
        concessao,
      );
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO avaliacao (escola_id,matricula_id,aula_pratica_id,modulo_id,avaliador_id,tipo,data_avaliacao,nota,nota_maxima,resultado,observacoes,criado_por) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [
          actor.escolaId,
          dto.matriculaId,
          dto.aulaPraticaId ?? null,
          dto.moduloId ?? null,
          dto.avaliadorId ?? null,
          dto.tipo,
          dto.dataAvaliacao,
          dto.nota ?? null,
          maxima,
          resultado,
          dto.observacoes ?? null,
          actor.id,
        ],
      );
      await this.audit(m, actor, 'CRIAR', rows[0].id, dto);
      return { id: rows[0].id };
    });
  }
  async editar(
    id: string,
    dto: AtualizarAvaliacaoDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.db.transaction(async (m) => {
      const atual = await this.own(id, actor, concessao, m, true);
      const dados: CriarAvaliacaoDto = {
        matriculaId: atual.matriculaId,
        aulaPraticaId: dto.aulaPraticaId ?? atual.aulaPraticaId ?? undefined,
        moduloId: dto.moduloId ?? atual.moduloId ?? undefined,
        avaliadorId: dto.avaliadorId ?? atual.avaliadorId ?? undefined,
        tipo: dto.tipo ?? atual.tipo,
        dataAvaliacao:
          dto.dataAvaliacao ?? String(atual.dataAvaliacao).slice(0, 10),
        nota:
          dto.nota === undefined
            ? atual.nota === null
              ? null
              : Number(atual.nota)
            : dto.nota,
        observacoes: dto.observacoes ?? atual.observacoes ?? undefined,
      };
      const { maxima, resultado } = await this.referencias(
        m,
        dados,
        actor,
        concessao,
      );
      await m.query(
        `UPDATE avaliacao SET aula_pratica_id=$1,modulo_id=$2,avaliador_id=$3,tipo=$4,data_avaliacao=$5,nota=$6,nota_maxima=$7,resultado=$8,observacoes=$9,atualizado_em=now() WHERE id=$10 AND escola_id=$11`,
        [
          dados.aulaPraticaId ?? null,
          dados.moduloId ?? null,
          dados.avaliadorId ?? null,
          dados.tipo,
          dados.dataAvaliacao,
          dados.nota ?? null,
          maxima,
          resultado,
          dados.observacoes ?? null,
          id,
          actor.escolaId,
        ],
      );
      await this.audit(m, actor, 'EDITAR', id, dto);
      return this.own(id, actor, concessao, m);
    });
  }
}
