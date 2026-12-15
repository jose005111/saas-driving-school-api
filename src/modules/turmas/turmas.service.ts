import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { Concessao } from '../acesso/resolver-permissoes';
import { filtroFilial, metaPaginacao } from '../../common/db/consulta';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import {
  AtualizarTurmaDto,
  CriarTurmaDto,
  TurmasQueryDto,
} from './dto/turmas.dto';

type Actor = UtilizadorAutenticado;
type Db = DataSource | EntityManager;
type TurmaOwn = {
  id: string;
  filialId: string;
  categoriaId: string;
  estado: string;
  vagas: number;
  dataInicio: string;
  dataFimPrevista: string;
  instrutorResponsavelId: string | null;
};
type TurmaDatas = Pick<TurmaOwn, 'dataInicio' | 'dataFimPrevista'> & {
  horaInicio?: string;
  horaFim?: string;
};
const campos = `t.id,t.codigo,t.nome,t.ano,t.turno,t.estado,t.filial_id AS "filialId",t.categoria_id AS "categoriaId",t.curriculo_id AS "curriculoId",t.instrutor_responsavel_id AS "instrutorResponsavelId",t.data_inicio AS "dataInicio",t.data_fim_prevista AS "dataFimPrevista",t.data_fim_real AS "dataFimReal",t.vagas,t.dias_semana AS "diasSemana",to_char(t.hora_inicio,'HH24:MI') AS "horaInicio",to_char(t.hora_fim,'HH24:MI') AS "horaFim",t.local,t.observacoes AS observacoes,r.vagas_ocupadas AS "vagasOcupadas",r.vagas_livres AS "vagasLivres",r.aulas_total AS "aulasTotal",r.aulas_realizadas AS "aulasRealizadas",json_build_object('id',c.id,'codigo',c.codigo,'nome',c.nome) AS categoria,json_build_object('id',f.id,'nome',f.nome) AS filial,CASE WHEN i.id IS NULL THEN NULL ELSE json_build_object('id',i.id,'nomeCompleto',i.nome_completo) END AS "instrutorResponsavel"`;
const joins = `FROM turma t JOIN vw_turma_resumo r ON r.turma_id=t.id JOIN categoria_carta c ON c.id=t.categoria_id JOIN filial f ON f.id=t.filial_id LEFT JOIN instrutor i ON i.id=t.instrutor_responsavel_id`;
const ordens: Record<string, string> = {
  ano: 't.ano',
  dataInicio: 't.data_inicio',
  codigo: 't.codigo',
  nome: 't.nome',
  estado: 't.estado',
  vagasLivres: 'r.vagas_livres',
};
const transicoes: Record<string, string[]> = {
  PLANEADA: ['ABERTA'],
  ABERTA: ['EM_CURSO'],
  EM_CURSO: ['CONCLUIDA'],
  CONCLUIDA: [],
  CANCELADA: [],
};

function dataFiltroValida(valor: string): boolean {
  const data = new Date(`${valor}T00:00:00Z`);
  return (
    !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor
  );
}

@Injectable()
export class TurmasService {
  constructor(private readonly db: DataSource) {}

  private escopo(
    params: unknown[],
    actor: Actor,
    concessao?: Concessao,
  ): string {
    let sql = filtroFilial(params, concessao, 't.filial_id');
    if (concessao?.escopo === 'PROPRIO') {
      params.push(actor.id);
      sql += ` AND EXISTS (SELECT 1 FROM instrutor pi WHERE pi.id=t.instrutor_responsavel_id AND pi.utilizador_id=$${params.length})`;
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
    const rows = await m.query<TurmaOwn[]>(
      `SELECT t.id,t.filial_id AS "filialId",t.categoria_id AS "categoriaId",t.estado,t.vagas,t.data_inicio AS "dataInicio",t.data_fim_prevista AS "dataFimPrevista",t.instrutor_responsavel_id AS "instrutorResponsavelId" FROM turma t WHERE t.id=$1 AND t.escola_id=$2 AND t.eliminado_em IS NULL ${this.escopo(params, actor, concessao)} ${lock ? 'FOR UPDATE' : ''}`,
      params,
    );
    if (!rows.length) throw new NotFoundException('Turma não encontrada');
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
      `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,dados_depois) VALUES ($1,$2,$3,'turma',$4,$5)`,
      [actor.escolaId, actor.id, acao, id, JSON.stringify(dados)],
    );
  }

  async listar(q: TurmasQueryDto, actor: Actor, concessao?: Concessao) {
    for (const valor of [
      q.dataInicioDe,
      q.dataInicioAte,
      q.dataFimPrevistaDe,
      q.dataFimPrevistaAte,
    ])
      if (valor && !dataFiltroValida(valor))
        throw new UnprocessableEntityException('Data de filtro inválida');
    if (q.dataInicioDe && q.dataInicioAte && q.dataInicioDe > q.dataInicioAte)
      throw new UnprocessableEntityException('Intervalo de início inválido');
    if (
      q.dataFimPrevistaDe &&
      q.dataFimPrevistaAte &&
      q.dataFimPrevistaDe > q.dataFimPrevistaAte
    )
      throw new UnprocessableEntityException(
        'Intervalo de fim previsto inválido',
      );
    const params: unknown[] = [actor.escolaId];
    let where = `WHERE t.escola_id=$1 AND t.eliminado_em IS NULL${this.escopo(params, actor, concessao)}`;
    for (const [col, val] of [
      ['t.ano', q.ano],
      ['t.estado', q.estado],
      ['t.filial_id', q.filialId],
      ['t.categoria_id', q.categoriaId],
      ['t.instrutor_responsavel_id', q.instrutorId],
      ['t.turno', q.turno],
    ] as const)
      if (val !== undefined) {
        params.push(val);
        where += ` AND ${col}=$${params.length}`;
      }
    if (q.comVagas === 'true') where += ' AND r.vagas_livres>0';
    if (q.comVagas === 'false') where += ' AND r.vagas_livres<=0';
    for (const [col, operador, valor] of [
      ['t.data_inicio', '>=', q.dataInicioDe],
      ['t.data_inicio', '<=', q.dataInicioAte],
      ['t.data_fim_prevista', '>=', q.dataFimPrevistaDe],
      ['t.data_fim_prevista', '<=', q.dataFimPrevistaAte],
      ['r.vagas_livres', '>=', q.minVagasLivres],
    ] as const)
      if (valor !== undefined) {
        params.push(valor);
        where += ` AND ${col}${operador}$${params.length}`;
      }
    if (q.diaSemana !== undefined) {
      params.push(q.diaSemana);
      where += ` AND $${params.length}=ANY(t.dias_semana)`;
    }
    if (q.semInstrutor === 'true')
      where += ' AND t.instrutor_responsavel_id IS NULL';
    if (q.semInstrutor === 'false')
      where += ' AND t.instrutor_responsavel_id IS NOT NULL';
    if (q.search?.trim()) {
      params.push(`%${q.search.trim().replace(/[\\%_]/g, '\\$&')}%`);
      where += ` AND (f_unaccent(lower(t.codigo)) LIKE f_unaccent(lower($${params.length})) ESCAPE '\\' OR f_unaccent(lower(t.nome)) LIKE f_unaccent(lower($${params.length})) ESCAPE '\\')`;
    }
    const count = await this.db.query<{ total: string }[]>(
      `SELECT count(*) AS total ${joins} ${where}`,
      params,
    );
    const total = Number(count[0].total);
    const order = q.ordenar
      ? `${ordens[q.ordenar]} ${q.ordem.toUpperCase()},t.id`
      : 't.ano DESC,t.data_inicio DESC,t.id';
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT ${campos} ${joins} ${where} ORDER BY ${order} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, q.limit, (q.page - 1) * q.limit],
    );
    return { data: rows, meta: metaPaginacao(q.page, q.limit, total) };
  }

  async anos(actor: Actor, concessao?: Concessao) {
    const params: unknown[] = [actor.escolaId];
    const where = `WHERE t.escola_id=$1 AND t.eliminado_em IS NULL${this.escopo(params, actor, concessao)}`;
    const rows = await this.db.query<{ ano: number; total: number }[]>(
      `SELECT t.ano,count(*)::int AS total FROM turma t ${where} GROUP BY t.ano ORDER BY t.ano DESC`,
      params,
    );
    return rows;
  }

  async detalhe(id: string, actor: Actor, concessao?: Concessao) {
    await this.own(id, actor, concessao);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT ${campos} ${joins} WHERE t.id=$1 AND t.escola_id=$2 AND t.eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    return rows[0];
  }

  private validarDatas(dto: Partial<CriarTurmaDto>, atual?: TurmaDatas) {
    const inicio = dto.dataInicio ?? atual?.dataInicio;
    const fim = dto.dataFimPrevista ?? atual?.dataFimPrevista;
    const dataValida = (valor: string) => {
      const data = new Date(`${valor}T00:00:00Z`);
      return (
        /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
        !Number.isNaN(data.getTime()) &&
        data.toISOString().slice(0, 10) === valor
      );
    };
    if (inicio && !dataValida(inicio))
      throw new UnprocessableEntityException('Data de início inválida');
    if (fim && !dataValida(fim))
      throw new UnprocessableEntityException('Data de fim inválida');
    if (inicio && fim && fim < inicio)
      throw new UnprocessableEntityException('Data de fim anterior ao início');
    const hi = dto.horaInicio ?? atual?.horaInicio,
      hf = dto.horaFim ?? atual?.horaFim;
    if (hi && hf && hf <= hi)
      throw new UnprocessableEntityException('Hora de fim anterior ao início');
    if (
      dto.diasSemana &&
      new Set(dto.diasSemana).size !== dto.diasSemana.length
    )
      throw new UnprocessableEntityException('Dias da semana duplicados');
    if (
      dto.ano !== undefined &&
      inicio &&
      dto.ano !== Number(inicio.slice(0, 4))
    )
      throw new UnprocessableEntityException('Ano diferente da data de início');
  }

  private async referencias(
    m: EntityManager,
    dto: Partial<CriarTurmaDto>,
    actor: Actor,
    concessao?: Concessao,
  ) {
    if (dto.filialId) {
      const f = await m.query<{ id: string }[]>(
        `SELECT id FROM filial WHERE id=$1 AND escola_id=$2 AND ativa=true AND eliminado_em IS NULL`,
        [dto.filialId, actor.escolaId],
      );
      if (!f.length) throw new NotFoundException('Filial não encontrada');
      if (concessao) garantirEscopoEscrita(concessao, dto.filialId, false);
    }
    if (dto.categoriaId) {
      const c = await m.query<{ id: string }[]>(
        `SELECT id FROM categoria_carta WHERE id=$1 AND escola_id=$2 AND ativa=true AND eliminado_em IS NULL`,
        [dto.categoriaId, actor.escolaId],
      );
      if (!c.length) throw new NotFoundException('Categoria não encontrada');
    }
    if (dto.instrutorResponsavelId) {
      const i = await m.query<{ id: string; filialId: string }[]>(
        `SELECT id,filial_id AS "filialId" FROM instrutor WHERE id=$1 AND escola_id=$2 AND ativo=true AND funcao IN ('TEORICO','AMBOS') AND eliminado_em IS NULL`,
        [dto.instrutorResponsavelId, actor.escolaId],
      );
      if (!i.length)
        throw new NotFoundException('Instrutor teórico não encontrado');
      if (dto.filialId && i[0].filialId !== dto.filialId)
        throw new UnprocessableEntityException('Instrutor de outra filial');
    }
    if (dto.curriculoId && dto.categoriaId) {
      const cu = await m.query<{ id: string }[]>(
        `SELECT id FROM curriculo WHERE id=$1 AND escola_id=$2 AND categoria_id=$3 AND ativo=true AND eliminado_em IS NULL`,
        [dto.curriculoId, actor.escolaId, dto.categoriaId],
      );
      if (!cu.length)
        throw new NotFoundException(
          'Currículo não encontrado para a categoria',
        );
    }
  }

  async criar(dto: CriarTurmaDto, actor: Actor, concessao?: Concessao) {
    this.validarDatas(dto);
    if (!dto.codigo.trim() || !dto.nome.trim())
      throw new UnprocessableEntityException('Código e nome são obrigatórios');
    if (['CONCLUIDA', 'CANCELADA'].includes(dto.estado ?? ''))
      throw new UnprocessableEntityException('Estado inicial inválido');
    if (concessao?.escopo === 'PROPRIO') throw new NotFoundException();
    return this.db.transaction(async (m) => {
      await this.referencias(m, dto, actor, concessao);
      let curriculoId = dto.curriculoId;
      if (!curriculoId) {
        const cu = await m.query<{ id: string }[]>(
          `SELECT id FROM curriculo WHERE escola_id=$1 AND categoria_id=$2 AND ativo=true AND eliminado_em IS NULL AND vigente_desde<=CURRENT_DATE AND (vigente_ate IS NULL OR vigente_ate>=CURRENT_DATE) ORDER BY vigente_desde DESC,criado_em DESC LIMIT 1`,
          [actor.escolaId, dto.categoriaId],
        );
        if (!cu.length)
          throw new UnprocessableEntityException({
            codigo: 'CURRICULO_INDISPONIVEL',
            message: 'Não existe currículo vigente',
          });
        curriculoId = cu[0].id;
      }
      try {
        const rows = await m.query<{ id: string }[]>(
          `INSERT INTO turma (escola_id,filial_id,categoria_id,curriculo_id,instrutor_responsavel_id,codigo,nome,ano,turno,data_inicio,data_fim_prevista,vagas,dias_semana,hora_inicio,hora_fim,local,estado,observacoes,criado_por) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
          [
            actor.escolaId,
            dto.filialId,
            dto.categoriaId,
            curriculoId,
            dto.instrutorResponsavelId ?? null,
            dto.codigo.trim(),
            dto.nome.trim(),
            Number(dto.dataInicio.slice(0, 4)),
            dto.turno,
            dto.dataInicio,
            dto.dataFimPrevista,
            dto.vagas,
            dto.diasSemana,
            dto.horaInicio,
            dto.horaFim,
            dto.local ?? null,
            dto.estado ?? 'PLANEADA',
            dto.observacoes ?? null,
            actor.id,
          ],
        );
        await this.audit(m, actor, 'CRIAR', rows[0].id, dto);
        return { id: rows[0].id };
      } catch (e: unknown) {
        if (
          typeof e === 'object' &&
          e !== null &&
          'code' in e &&
          e.code === '23505'
        )
          throw new ConflictException({
            codigo: 'TURMA_CODIGO_DUPLICADO',
            message: 'Código de turma já utilizado',
          });
        throw e;
      }
    });
  }

  async editar(
    id: string,
    dto: AtualizarTurmaDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    if (
      (dto.codigo !== undefined && !dto.codigo.trim()) ||
      (dto.nome !== undefined && !dto.nome.trim())
    )
      throw new UnprocessableEntityException(
        'Código e nome não podem ficar vazios',
      );
    return this.db.transaction(async (m) => {
      const atual = await this.own(id, actor, concessao, m, true);
      const full = await m.query<
        {
          categoriaId: string;
          curriculoId: string | null;
          filialId: string;
          horaInicio: string;
          horaFim: string;
        }[]
      >(
        `SELECT categoria_id AS "categoriaId",curriculo_id AS "curriculoId",filial_id AS "filialId",to_char(hora_inicio,'HH24:MI') AS "horaInicio",to_char(hora_fim,'HH24:MI') AS "horaFim" FROM turma WHERE id=$1`,
        [id],
      );
      this.validarDatas(dto, { ...atual, ...full[0] });
      if (
        concessao?.escopo === 'PROPRIO' &&
        dto.filialId &&
        dto.filialId !== atual.filialId
      )
        throw new NotFoundException('Filial não encontrada');
      await this.referencias(
        m,
        {
          ...dto,
          categoriaId: dto.categoriaId ?? atual.categoriaId,
          filialId: dto.filialId ?? atual.filialId,
          curriculoId: dto.curriculoId ?? full[0].curriculoId ?? undefined,
          instrutorResponsavelId:
            dto.instrutorResponsavelId ??
            atual.instrutorResponsavelId ??
            undefined,
        },
        actor,
        concessao?.escopo === 'PROPRIO' ? undefined : concessao,
      );
      if (dto.vagas !== undefined) {
        const n = await m.query<{ total: string }[]>(
          `SELECT count(*) AS total FROM matricula_turma WHERE turma_id=$1 AND saida_em IS NULL`,
          [id],
        );
        if (dto.vagas < Number(n[0].total))
          throw new UnprocessableEntityException(
            'Vagas inferiores às inscrições atuais',
          );
      }
      if (dto.categoriaId && dto.categoriaId !== atual.categoriaId) {
        const n = await m.query<{ total: string }[]>(
          `SELECT count(*) AS total FROM matricula_turma WHERE turma_id=$1 AND saida_em IS NULL`,
          [id],
        );
        if (Number(n[0].total) > 0)
          throw new UnprocessableEntityException(
            'Não é possível mudar a categoria com estudantes inscritos',
          );
      }
      const map: Record<string, string> = {
        codigo: 'codigo',
        nome: 'nome',
        categoriaId: 'categoria_id',
        curriculoId: 'curriculo_id',
        filialId: 'filial_id',
        instrutorResponsavelId: 'instrutor_responsavel_id',
        turno: 'turno',
        dataInicio: 'data_inicio',
        dataFimPrevista: 'data_fim_prevista',
        vagas: 'vagas',
        diasSemana: 'dias_semana',
        horaInicio: 'hora_inicio',
        horaFim: 'hora_fim',
        local: 'local',
        observacoes: 'observacoes',
      };
      const updates: Record<string, unknown> = { ...dto };
      const entries = Object.entries(updates).filter(
        ([k, v]) => k in map && v !== undefined,
      );
      if (dto.dataInicio)
        entries.push(['ano', Number(dto.dataInicio.slice(0, 4))]);
      if (!entries.length) return { id };
      const values = entries.map(([, v]) => v);
      const set = entries
        .map(([k], i) => `${map[k] ?? 'ano'}=$${i + 1}`)
        .join(',');
      try {
        await m.query(
          `UPDATE turma SET ${set},atualizado_em=now() WHERE id=$${values.length + 1} AND escola_id=$${values.length + 2}`,
          [...values, id, actor.escolaId],
        );
      } catch (e: unknown) {
        if (
          typeof e === 'object' &&
          e !== null &&
          'code' in e &&
          e.code === '23505'
        )
          throw new ConflictException({
            codigo: 'TURMA_CODIGO_DUPLICADO',
            message: 'Código de turma já utilizado',
          });
        throw e;
      }
      await this.audit(m, actor, 'EDITAR', id, dto);
      return { id };
    });
  }

  async estado(
    id: string,
    estado: string,
    dataFimReal: string | undefined,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.db.transaction(async (m) => {
      const t = await this.own(id, actor, concessao, m, true);
      if (!transicoes[t.estado]?.includes(estado))
        throw new ConflictException({
          codigo: 'TURMA_ESTADO_INVALIDO',
          message: 'Transição de estado inválida',
        });
      if (estado === 'CONCLUIDA') {
        const data = dataFimReal ?? new Date().toISOString().slice(0, 10);
        if (data < t.dataInicio)
          throw new UnprocessableEntityException(
            'Data de conclusão anterior ao início',
          );
        await m.query(
          `UPDATE turma SET estado=$1,data_fim_real=$2,atualizado_em=now() WHERE id=$3`,
          [estado, data, id],
        );
      } else
        await m.query(
          `UPDATE turma SET estado=$1,atualizado_em=now() WHERE id=$2`,
          [estado, id],
        );
      await this.audit(m, actor, 'MUDAR_ESTADO', id, { estado });
      return { id, estado };
    });
  }

  async cancelar(
    id: string,
    motivo: string,
    actor: Actor,
    concessao?: Concessao,
  ) {
    if (!motivo.trim())
      throw new UnprocessableEntityException('Motivo obrigatório');
    return this.db.transaction(async (m) => {
      const t = await this.own(id, actor, concessao, m, true);
      if (['CONCLUIDA', 'CANCELADA'].includes(t.estado))
        throw new ConflictException({
          codigo: 'TURMA_ESTADO_INVALIDO',
          message: 'Turma não pode ser cancelada',
        });
      await m.query(
        `UPDATE turma SET estado='CANCELADA',atualizado_em=now() WHERE id=$1`,
        [id],
      );
      await m.query(
        `UPDATE matricula_turma SET saida_em=GREATEST(entrada_em,CURRENT_DATE),motivo_saida='TURMA_CANCELADA' WHERE turma_id=$1 AND saida_em IS NULL`,
        [id],
      );
      await m.query(
        `UPDATE aula_teorica SET estado='CANCELADA',observacoes=concat_ws(E'\n',observacoes,$2),atualizado_em=now() WHERE turma_id=$1 AND estado='AGENDADA'`,
        [id, motivo.trim()],
      );
      await this.audit(m, actor, 'CANCELAR', id, { motivo });
      return { id, estado: 'CANCELADA' };
    });
  }

  async estudantes(
    id: string,
    q: { page: number; limit: number },
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.own(id, actor, concessao);
    const count = await this.db.query<{ total: string }[]>(
      `SELECT count(*) AS total FROM matricula_turma mt WHERE mt.turma_id=$1 AND mt.escola_id=$2 AND mt.saida_em IS NULL`,
      [id, actor.escolaId],
    );
    const data = await this.db.query<Record<string, unknown>[]>(
      `SELECT mt.matricula_id AS "matriculaId",m.codigo AS "matriculaCodigo",m.estado AS "matriculaEstado",s.id AS "estudanteId",s.nome_completo AS "nomeCompleto",s.numero AS "numero",mt.entrada_em AS "entradaEm" FROM matricula_turma mt JOIN matricula m ON m.id=mt.matricula_id JOIN estudante s ON s.id=m.estudante_id WHERE mt.turma_id=$1 AND mt.escola_id=$2 AND mt.saida_em IS NULL ORDER BY s.nome_completo,s.id LIMIT $3 OFFSET $4`,
      [id, actor.escolaId, q.limit, (q.page - 1) * q.limit],
    );
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  private async inscrever(
    m: EntityManager,
    turmaId: string,
    matriculaId: string,
    actor: Actor,
    concessao?: Concessao,
  ) {
    const t = await this.own(turmaId, actor, concessao, m, true);
    if (!['PLANEADA', 'ABERTA', 'EM_CURSO'].includes(t.estado))
      throw new ConflictException({
        codigo: 'TURMA_ESTADO_INVALIDO',
        message: 'Turma não aceita inscrições',
      });
    const mat = await m.query<
      { id: string; categoriaId: string; filialId: string; estado: string }[]
    >(
      `SELECT id,categoria_id AS "categoriaId",filial_id AS "filialId",estado FROM matricula WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL FOR UPDATE`,
      [matriculaId, actor.escolaId],
    );
    if (!mat.length) throw new NotFoundException('Matrícula não encontrada');
    if (!['PENDENTE', 'ATIVA', 'SUSPENSA'].includes(mat[0].estado))
      throw new ConflictException('Matrícula encerrada');
    if (mat[0].categoriaId !== t.categoriaId)
      throw new UnprocessableEntityException({
        codigo: 'CATEGORIA_INCOMPATIVEL',
        message: 'Categoria incompatível',
      });
    if (concessao) garantirEscopoEscrita(concessao, mat[0].filialId, false);
    const atual = await m.query<{ id: string }[]>(
      `SELECT id FROM matricula_turma WHERE matricula_id=$1 AND saida_em IS NULL`,
      [matriculaId],
    );
    if (atual.length)
      throw new ConflictException({
        codigo: 'MATRICULA_JA_TEM_TURMA',
        message: 'Matrícula já inscrita numa turma',
      });
    const n = await m.query<{ total: string }[]>(
      `SELECT count(*) AS total FROM matricula_turma WHERE turma_id=$1 AND saida_em IS NULL`,
      [turmaId],
    );
    if (Number(n[0].total) >= t.vagas)
      throw new ConflictException({
        codigo: 'TURMA_SEM_VAGAS',
        message: 'Turma sem vagas',
      });
    await m.query(
      `INSERT INTO matricula_turma(escola_id,matricula_id,turma_id,criado_por) VALUES($1,$2,$3,$4)`,
      [actor.escolaId, matriculaId, turmaId, actor.id],
    );
  }

  async adicionarEstudante(
    id: string,
    matriculaId: string,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.db.transaction(async (m) => {
      await this.inscrever(m, id, matriculaId, actor, concessao);
      await this.audit(m, actor, 'INSCREVER', id, { matriculaId });
      return { matriculaId, turmaId: id };
    });
  }

  async removerEstudante(
    id: string,
    matriculaId: string,
    motivo: string | undefined,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.db.transaction(async (m) => {
      await this.own(id, actor, concessao, m, true);
      const rows = await m.query<{ id: string }[]>(
        `UPDATE matricula_turma SET saida_em=GREATEST(entrada_em,CURRENT_DATE),motivo_saida=$1 WHERE turma_id=$2 AND matricula_id=$3 AND escola_id=$4 AND saida_em IS NULL RETURNING id`,
        [motivo ?? 'REMOVIDA', id, matriculaId, actor.escolaId],
      );
      if (!rows.length) throw new NotFoundException('Inscrição não encontrada');
      await this.audit(m, actor, 'REMOVER_ESTUDANTE', id, {
        matriculaId,
        motivo,
      });
      return { matriculaId, turmaId: id };
    });
  }

  async transferir(
    id: string,
    matriculaId: string,
    destinoId: string,
    motivo: string | undefined,
    actor: Actor,
    concessao?: Concessao,
  ) {
    if (id === destinoId)
      throw new UnprocessableEntityException('Turmas iguais');
    return this.db.transaction(async (m) => {
      // Lock both rows in a stable order to avoid deadlocks between simultaneous transfers.
      for (const turmaId of [id, destinoId].sort())
        await this.own(turmaId, actor, concessao, m, true);
      const atual = await m.query<{ id: string }[]>(
        `SELECT id FROM matricula_turma WHERE turma_id=$1 AND matricula_id=$2 AND escola_id=$3 AND saida_em IS NULL`,
        [id, matriculaId, actor.escolaId],
      );
      if (!atual.length)
        throw new NotFoundException('Inscrição não encontrada');
      await m.query(
        `UPDATE matricula_turma SET saida_em=GREATEST(entrada_em,CURRENT_DATE),motivo_saida=$1 WHERE id=$2`,
        [motivo ?? 'TRANSFERIDA', atual[0].id],
      );
      await this.inscrever(m, destinoId, matriculaId, actor, concessao);
      await this.audit(m, actor, 'TRANSFERIR_ESTUDANTE', id, {
        matriculaId,
        turmaDestinoId: destinoId,
        motivo,
      });
      return { matriculaId, turmaId: destinoId };
    });
  }

  async aulas(
    id: string,
    q: { page: number; limit: number },
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.own(id, actor, concessao);
    const count = await this.db.query<{ total: string }[]>(
      `SELECT count(*) AS total FROM aula_teorica WHERE turma_id=$1 AND escola_id=$2`,
      [id, actor.escolaId],
    );
    const data = await this.db.query<Record<string, unknown>[]>(
      `SELECT id,turma_id AS "turmaId",instrutor_id AS "instrutorId",modulo_id AS "moduloId",data,to_char(hora_inicio,'HH24:MI') AS "horaInicio",to_char(hora_fim,'HH24:MI') AS "horaFim",tema,sala,estado,observacoes FROM aula_teorica WHERE turma_id=$1 AND escola_id=$2 ORDER BY data,hora_inicio,id LIMIT $3 OFFSET $4`,
      [id, actor.escolaId, q.limit, (q.page - 1) * q.limit],
    );
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(count[0].total)),
    };
  }

  async gerarAulas(id: string, actor: Actor, concessao?: Concessao) {
    return this.db.transaction(async (m) => {
      const turma = await this.own(id, actor, concessao, m, true);
      if (!['PLANEADA', 'ABERTA', 'EM_CURSO'].includes(turma.estado))
        throw new ConflictException({
          codigo: 'TURMA_ESTADO_INVALIDO',
          message: 'Turma não aceita novas aulas',
        });
      if (!turma.instrutorResponsavelId)
        throw new UnprocessableEntityException(
          'Defina um instrutor responsável antes de gerar aulas',
        );
      const rows = await m.query<{ previstas: string; criadas: string }[]>(
        `WITH datas AS (
           SELECT g.d::date AS dia FROM generate_series($2::date,$3::date,'1 day'::interval) AS g(d)
           JOIN turma t ON t.id=$1 WHERE EXTRACT(ISODOW FROM g.d)::int = ANY(t.dias_semana)
         ), criadas AS (
           INSERT INTO aula_teorica (escola_id,turma_id,instrutor_id,data,hora_inicio,hora_fim,sala,estado,criado_por)
           SELECT $4,$1,$5,d.dia,t.hora_inicio,t.hora_fim,left(t.local,100),'AGENDADA',$6 FROM datas d JOIN turma t ON t.id=$1
           WHERE NOT EXISTS (SELECT 1 FROM aula_teorica a WHERE a.turma_id=$1 AND a.data=d.dia)
           RETURNING id
         ) SELECT (SELECT count(*) FROM datas) AS previstas,(SELECT count(*) FROM criadas) AS criadas`,
        [
          id,
          turma.dataInicio,
          turma.dataFimPrevista,
          actor.escolaId,
          turma.instrutorResponsavelId,
          actor.id,
        ],
      );
      const criadas = Number(rows[0].criadas);
      const ignoradas = Number(rows[0].previstas) - criadas;
      await this.audit(m, actor, 'GERAR_AULAS', id, { criadas, ignoradas });
      return { criadas, ignoradas };
    });
  }
}
