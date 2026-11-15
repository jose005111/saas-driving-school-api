import {
  ConflictException,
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
  AulasTeoricasQueryDto,
  AtualizarAulaTeoricaDto,
  CriarAulaTeoricaDto,
  PresencaDto,
} from './dto/aulas-teoricas.dto';

type Actor = UtilizadorAutenticado;
type Db = DataSource | EntityManager;
export interface AulaRow {
  id: string;
  turmaId: string;
  instrutorId: string;
  moduloId: string | null;
  data: string;
  horaInicio: string;
  horaFim: string;
  tema: string | null;
  sala: string | null;
  estado: string;
  observacoes: string | null;
  filialId: string;
}
interface TurmaRow {
  id: string;
  filialId: string;
  curriculoId: string | null;
  estado: string;
  dataInicio: string;
  dataFimPrevista: string;
}
const campos = `a.id,a.turma_id AS "turmaId",a.instrutor_id AS "instrutorId",a.modulo_id AS "moduloId",a.data,to_char(a.hora_inicio,'HH24:MI') AS "horaInicio",to_char(a.hora_fim,'HH24:MI') AS "horaFim",a.tema,a.sala,a.estado,a.observacoes AS observacoes,t.nome AS "turmaNome",t.codigo AS "turmaCodigo",i.nome_completo AS "instrutorNome",t.filial_id AS "filialId"`;
const joins = `FROM aula_teorica a JOIN turma t ON t.id=a.turma_id AND t.escola_id=a.escola_id JOIN instrutor i ON i.id=a.instrutor_id AND i.escola_id=a.escola_id`;

function validarData(valor: string): void {
  const data = new Date(`${valor}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor)
    throw new UnprocessableEntityException('Data inválida');
}

@Injectable()
export class AulasTeoricasService {
  constructor(private readonly db: DataSource) {}

  private escopo(params: unknown[], actor: Actor, concessao?: Concessao) {
    let sql = filtroFilial(params, concessao, 't.filial_id');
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
    const rows = await m.query<AulaRow[]>(
      `SELECT ${campos} ${joins} WHERE a.id=$1 AND a.escola_id=$2 AND t.eliminado_em IS NULL${this.escopo(params, actor, concessao)}${lock ? ' FOR UPDATE OF a' : ''}`,
      params,
    );
    if (!rows.length)
      throw new NotFoundException('Aula teórica não encontrada');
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
      `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,dados_depois) VALUES ($1,$2,$3,'aula_teorica',$4,$5)`,
      [actor.escolaId, actor.id, acao, id, JSON.stringify(dados)],
    );
  }

  async listar(q: AulasTeoricasQueryDto, actor: Actor, concessao?: Concessao) {
    if (q.de) validarData(q.de);
    if (q.ate) validarData(q.ate);
    if (q.de && q.ate && q.de > q.ate)
      throw new UnprocessableEntityException('Intervalo de datas inválido');
    const params: unknown[] = [actor.escolaId];
    let where = `WHERE a.escola_id=$1 AND t.eliminado_em IS NULL${this.escopo(params, actor, concessao)}`;
    for (const [col, val, op] of [
      ['a.turma_id', q.turmaId, '='],
      ['a.instrutor_id', q.instrutorId, '='],
      ['a.estado', q.estado, '='],
      ['a.data', q.de, '>='],
      ['a.data', q.ate, '<='],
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
    const data = await this.db.query<AulaRow[]>(
      `SELECT ${campos} ${joins} ${where} ORDER BY a.data DESC,a.hora_inicio DESC,a.id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, q.limit, (q.page - 1) * q.limit],
    );
    return { data, meta: metaPaginacao(q.page, q.limit, total) };
  }

  async detalhe(id: string, actor: Actor, concessao?: Concessao) {
    return this.own(id, actor, concessao);
  }

  private async referencias(
    m: EntityManager,
    turmaId: string,
    instrutorId: string,
    moduloId: string | undefined,
    actor: Actor,
    concessao?: Concessao,
  ) {
    const turma = await m.query<TurmaRow[]>(
      `SELECT id,filial_id AS "filialId",curriculo_id AS "curriculoId",estado,data_inicio AS "dataInicio",data_fim_prevista AS "dataFimPrevista" FROM turma WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [turmaId, actor.escolaId],
    );
    if (!turma.length) throw new NotFoundException('Turma não encontrada');
    const instrutor = await m.query<
      { id: string; filialId: string; utilizadorId: string | null }[]
    >(
      `SELECT id,filial_id AS "filialId",utilizador_id AS "utilizadorId" FROM instrutor WHERE id=$1 AND escola_id=$2 AND ativo=true AND eliminado_em IS NULL AND funcao IN ('TEORICO','AMBOS')`,
      [instrutorId, actor.escolaId],
    );
    if (!instrutor.length)
      throw new NotFoundException('Instrutor não encontrado');
    if (instrutor[0].filialId !== turma[0].filialId)
      throw new UnprocessableEntityException(
        'Instrutor pertence a outra filial',
      );
    if (concessao)
      garantirEscopoEscrita(
        concessao,
        turma[0].filialId,
        instrutor[0].utilizadorId === actor.id,
      );
    if (['CONCLUIDA', 'CANCELADA'].includes(turma[0].estado))
      throw new ConflictException('Turma não aceita novas aulas');
    if (moduloId) {
      const modulo = await m.query<{ id: string }[]>(
        `SELECT id FROM curriculo_modulo WHERE id=$1 AND escola_id=$2 AND curriculo_id=$3`,
        [moduloId, actor.escolaId, turma[0].curriculoId],
      );
      if (!modulo.length)
        throw new NotFoundException('Módulo não encontrado neste currículo');
    }
    return turma[0];
  }

  private validarHorario(
    data: string,
    inicio: string,
    fim: string,
    turma: TurmaRow,
  ) {
    validarData(data);
    if (fim <= inicio)
      throw new UnprocessableEntityException(
        'Hora de fim deve ser posterior ao início',
      );
    if (
      data < String(turma.dataInicio).slice(0, 10) ||
      data > String(turma.dataFimPrevista).slice(0, 10)
    )
      throw new UnprocessableEntityException(
        'A data deve estar no período da turma',
      );
  }

  private async semConflito(
    m: EntityManager,
    escolaId: string,
    turmaId: string,
    instrutorId: string,
    data: string,
    inicio: string,
    fim: string,
    ignorarId?: string,
  ) {
    const rows = await m.query<{ id: string }[]>(
      `SELECT id FROM aula_teorica WHERE escola_id=$1 AND data=$2 AND estado<>'CANCELADA' AND id IS DISTINCT FROM $7::uuid AND hora_inicio<$6::time AND hora_fim>$5::time AND (turma_id=$3 OR instrutor_id=$4) LIMIT 1`,
      [escolaId, data, turmaId, instrutorId, inicio, fim, ignorarId ?? null],
    );
    if (rows.length)
      throw new ConflictException(
        'Turma ou instrutor já tem aula neste horário',
      );
  }

  async criar(dto: CriarAulaTeoricaDto, actor: Actor, concessao?: Concessao) {
    return this.db.transaction(async (m) => {
      const turma = await this.referencias(
        m,
        dto.turmaId,
        dto.instrutorId,
        dto.moduloId,
        actor,
        concessao,
      );
      this.validarHorario(dto.data, dto.horaInicio, dto.horaFim, turma);
      await this.semConflito(
        m,
        actor.escolaId!,
        dto.turmaId,
        dto.instrutorId,
        dto.data,
        dto.horaInicio,
        dto.horaFim,
      );
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO aula_teorica (escola_id,turma_id,instrutor_id,modulo_id,data,hora_inicio,hora_fim,tema,sala,observacoes,criado_por) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [
          actor.escolaId,
          dto.turmaId,
          dto.instrutorId,
          dto.moduloId ?? null,
          dto.data,
          dto.horaInicio,
          dto.horaFim,
          dto.tema ?? null,
          dto.sala ?? null,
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
    dto: AtualizarAulaTeoricaDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.db.transaction(async (m) => {
      const atual = await this.own(id, actor, concessao, m, true);
      if (atual.estado !== 'AGENDADA')
        throw new ConflictException('Só é possível editar aulas agendadas');
      const turmaId = atual.turmaId;
      const instrutorId = dto.instrutorId ?? atual.instrutorId;
      const turma = await this.referencias(
        m,
        turmaId,
        instrutorId,
        dto.moduloId ?? atual.moduloId ?? undefined,
        actor,
        concessao,
      );
      this.validarHorario(
        dto.data ?? atual.data,
        dto.horaInicio ?? atual.horaInicio,
        dto.horaFim ?? atual.horaFim,
        turma,
      );
      await this.semConflito(
        m,
        actor.escolaId!,
        turmaId,
        instrutorId,
        dto.data ?? atual.data,
        dto.horaInicio ?? atual.horaInicio,
        dto.horaFim ?? atual.horaFim,
        id,
      );
      await m.query(
        `UPDATE aula_teorica SET turma_id=$1,instrutor_id=$2,modulo_id=$3,data=$4,hora_inicio=$5,hora_fim=$6,tema=$7,sala=$8,observacoes=$9,atualizado_em=now() WHERE id=$10 AND escola_id=$11`,
        [
          turmaId,
          instrutorId,
          dto.moduloId ?? atual.moduloId,
          dto.data ?? atual.data,
          dto.horaInicio ?? atual.horaInicio,
          dto.horaFim ?? atual.horaFim,
          dto.tema ?? atual.tema,
          dto.sala ?? atual.sala,
          dto.observacoes ?? atual.observacoes,
          id,
          actor.escolaId,
        ],
      );
      await this.audit(m, actor, 'EDITAR', id, dto);
      return this.own(id, actor, concessao, m);
    });
  }

  async transicao(
    id: string,
    estado: 'REALIZADA' | 'CANCELADA',
    actor: Actor,
    concessao?: Concessao,
    motivo?: string,
  ) {
    return this.db.transaction(async (m) => {
      const atual = await this.own(id, actor, concessao, m, true);
      if (atual.estado !== 'AGENDADA')
        throw new ConflictException('Aula já foi concluída ou cancelada');
      await m.query(
        `UPDATE aula_teorica SET estado=$1,observacoes=CASE WHEN $2::text IS NULL THEN observacoes ELSE concat_ws(E'\n',observacoes,$2::text) END,atualizado_em=now() WHERE id=$3 AND escola_id=$4`,
        [estado, motivo ?? null, id, actor.escolaId],
      );
      await this.audit(
        m,
        actor,
        estado === 'REALIZADA' ? 'CONCLUIR' : 'CANCELAR',
        id,
        { motivo },
      );
      return this.own(id, actor, concessao, m);
    });
  }

  async presencas(
    id: string,
    q: { page: number; limit: number },
    actor: Actor,
    concessao?: Concessao,
  ) {
    const aula = await this.own(id, actor, concessao);
    const params: unknown[] = [id, actor.escolaId, aula.turmaId, aula.data];
    const base = `FROM matricula_turma mt JOIN matricula m ON m.id=mt.matricula_id AND m.escola_id=$2 JOIN estudante e ON e.id=m.estudante_id AND e.escola_id=$2 LEFT JOIN presenca p ON p.aula_teorica_id=$1 AND p.matricula_id=m.id AND p.escola_id=$2 WHERE mt.turma_id=$3 AND mt.escola_id=$2 AND mt.entrada_em<=$4::date AND (mt.saida_em IS NULL OR mt.saida_em>=$4::date)`;
    const total = Number(
      (
        await this.db.query<{ total: string }[]>(
          `SELECT count(*) AS total ${base}`,
          params,
        )
      )[0].total,
    );
    const data = await this.db.query<
      {
        matriculaId: string;
        estudanteId: string;
        estudanteNome: string;
        estado: string | null;
      }[]
    >(
      `SELECT m.id AS "matriculaId",e.id AS "estudanteId",e.nome_completo AS "estudanteNome",m.codigo AS "matriculaCodigo",p.estado,p.observacao,p.registado_em AS "registadoEm" ${base} ORDER BY e.nome_completo,m.id LIMIT $5 OFFSET $6`,
      [...params, q.limit, (q.page - 1) * q.limit],
    );
    return { data, meta: metaPaginacao(q.page, q.limit, total) };
  }

  async registarPresencas(
    id: string,
    itens: PresencaDto[],
    actor: Actor,
    concessao?: Concessao,
  ) {
    if (
      !itens.length ||
      new Set(itens.map((item) => item.matriculaId)).size !== itens.length
    )
      throw new UnprocessableEntityException(
        'Lista de presenças vazia ou com matrículas repetidas',
      );
    return this.db.transaction(async (m) => {
      const aula = await this.own(id, actor, concessao, m, true);
      if (aula.estado === 'CANCELADA')
        throw new ConflictException(
          'Não é possível registar presenças numa aula cancelada',
        );
      const ids = itens.map((item) => item.matriculaId);
      const validos = await m.query<{ matriculaId: string }[]>(
        `SELECT mt.matricula_id AS "matriculaId" FROM matricula_turma mt JOIN matricula ma ON ma.id=mt.matricula_id AND ma.escola_id=$2 WHERE mt.turma_id=$1 AND mt.escola_id=$2 AND mt.matricula_id=ANY($3::uuid[]) AND mt.entrada_em<=$4::date AND (mt.saida_em IS NULL OR mt.saida_em>=$4::date)`,
        [aula.turmaId, actor.escolaId, ids, aula.data],
      );
      if (validos.length !== ids.length)
        throw new UnprocessableEntityException(
          'Há matrículas fora da turma na data da aula',
        );
      for (const item of itens)
        await m.query(
          `INSERT INTO presenca (escola_id,aula_teorica_id,matricula_id,estado,observacao,registado_por) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (aula_teorica_id,matricula_id) DO UPDATE SET estado=EXCLUDED.estado,observacao=EXCLUDED.observacao,registado_por=EXCLUDED.registado_por,registado_em=now()`,
          [
            actor.escolaId,
            id,
            item.matriculaId,
            item.estado,
            item.observacao ?? null,
            actor.id,
          ],
        );
      await this.audit(m, actor, 'REGISTAR_PRESENCAS', id, {
        total: itens.length,
      });
      return { registadas: itens.length };
    });
  }
}
