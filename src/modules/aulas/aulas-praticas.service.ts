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
  AgendarAulaPraticaDto,
  AulasPraticasQueryDto,
  ConcluirAulaPraticaDto,
  DisponibilidadeQueryDto,
  RemarcarAulaPraticaDto,
} from './dto/aulas-praticas.dto';

type Actor = UtilizadorAutenticado;
type Db = DataSource | EntityManager;
export interface AulaPraticaRow {
  id: string;
  filialId: string;
  matriculaId: string;
  instrutorId: string;
  veiculoId: string;
  inicio: Date;
  fim: Date;
  estado: string;
}
interface RecursosRow {
  filialId: string;
  estado: string;
  instrutorId: string | null;
  instrutorUtilizadorId: string | null;
  veiculoId: string | null;
}
interface ConfiguracaoRow {
  duracao: number;
  permiteAtraso: boolean;
  fuso: string;
}
const campos = `a.id,a.filial_id AS "filialId",a.matricula_id AS "matriculaId",m.estudante_id AS "estudanteId",e.nome_completo AS "estudanteNome",m.codigo AS "matriculaCodigo",a.instrutor_id AS "instrutorId",i.nome_completo AS "instrutorNome",a.veiculo_id AS "veiculoId",v.placa AS "veiculoPlaca",a.inicio,a.fim,a.tipo,a.estado,a.ponto_partida AS "pontoPartida",a.km_inicial AS "kmInicial",a.km_final AS "kmFinal",a.observacoes,a.motivo_cancelamento AS "motivoCancelamento"`;
const joins = `FROM aula_pratica a JOIN matricula m ON m.id=a.matricula_id AND m.escola_id=a.escola_id JOIN estudante e ON e.id=m.estudante_id AND e.escola_id=a.escola_id JOIN instrutor i ON i.id=a.instrutor_id AND i.escola_id=a.escola_id JOIN veiculo v ON v.id=a.veiculo_id AND v.escola_id=a.escola_id`;

function instante(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime()))
    throw new UnprocessableEntityException('Data ou hora inválida');
  return data;
}

@Injectable()
export class AulasPraticasService {
  constructor(private readonly db: DataSource) {}

  private escopo(params: unknown[], actor: Actor, concessao?: Concessao) {
    let sql = filtroFilial(params, concessao, 'a.filial_id');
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
    const rows = await m.query<AulaPraticaRow[]>(
      `SELECT ${campos} ${joins} WHERE a.id=$1 AND a.escola_id=$2${this.escopo(params, actor, concessao)}${lock ? ' FOR UPDATE OF a' : ''}`,
      params,
    );
    if (!rows.length)
      throw new NotFoundException('Aula prática não encontrada');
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
      `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,dados_depois) VALUES ($1,$2,$3,'aula_pratica',$4,$5)`,
      [actor.escolaId, actor.id, acao, id, JSON.stringify(dados)],
    );
  }

  async listar(q: AulasPraticasQueryDto, actor: Actor, concessao?: Concessao) {
    if (q.de) instante(q.de);
    if (q.ate) instante(q.ate);
    if (q.de && q.ate && q.de > q.ate)
      throw new UnprocessableEntityException('Intervalo inválido');
    const params: unknown[] = [actor.escolaId];
    let where = `WHERE a.escola_id=$1${this.escopo(params, actor, concessao)}`;
    for (const [col, val, op] of [
      ['a.instrutor_id', q.instrutorId, '='],
      ['a.veiculo_id', q.veiculoId, '='],
      ['a.matricula_id', q.matriculaId, '='],
      ['m.estudante_id', q.estudanteId, '='],
      ['a.filial_id', q.filialId, '='],
      ['a.estado', q.estado, '='],
      ['a.inicio', q.de, '>='],
      ['a.inicio', q.ate, '<='],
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
    const data = await this.db.query<AulaPraticaRow[]>(
      `SELECT ${campos} ${joins} ${where} ORDER BY a.inicio DESC,a.id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, q.limit, (q.page - 1) * q.limit],
    );
    return { data, meta: metaPaginacao(q.page, q.limit, total) };
  }

  async detalhe(id: string, actor: Actor, concessao?: Concessao) {
    return this.own(id, actor, concessao);
  }

  private async recursos(
    m: Db,
    matriculaId: string,
    instrutorId: string,
    veiculoId: string,
    actor: Actor,
    concessao?: Concessao,
  ) {
    const rows = await m.query<RecursosRow[]>(
      `SELECT ma.id,ma.filial_id AS "filialId",ma.categoria_id AS "categoriaId",ma.estado,
       i.id AS "instrutorId",i.utilizador_id AS "instrutorUtilizadorId",v.id AS "veiculoId"
       FROM matricula ma
       LEFT JOIN instrutor i ON i.id=$3 AND i.escola_id=ma.escola_id AND i.filial_id=ma.filial_id AND i.ativo=true AND i.eliminado_em IS NULL AND i.funcao IN ('PRATICO','AMBOS')
         AND (i.licenca_validade IS NULL OR i.licenca_validade>=CURRENT_DATE)
         AND EXISTS (SELECT 1 FROM instrutor_categoria ic WHERE ic.instrutor_id=i.id AND ic.categoria_id=ma.categoria_id)
       LEFT JOIN veiculo v ON v.id=$4 AND v.escola_id=ma.escola_id AND v.filial_id=ma.filial_id AND v.estado='DISPONIVEL' AND v.eliminado_em IS NULL AND (v.categoria_id IS NULL OR v.categoria_id=ma.categoria_id)
       WHERE ma.id=$1 AND ma.escola_id=$2 AND ma.eliminado_em IS NULL`,
      [matriculaId, actor.escolaId, instrutorId, veiculoId],
    );
    if (!rows.length) throw new NotFoundException('Matrícula não encontrada');
    const item = rows[0];
    if (concessao)
      garantirEscopoEscrita(
        concessao,
        item.filialId,
        item.instrutorUtilizadorId === actor.id,
      );
    if (item.estado !== 'ATIVA')
      throw new ConflictException('Matrícula deve estar ativa');
    if (!item.instrutorId)
      throw new UnprocessableEntityException(
        'Instrutor não habilitado para esta categoria e filial',
      );
    if (!item.veiculoId)
      throw new UnprocessableEntityException(
        'Veículo indisponível para esta categoria e filial',
      );
    return item;
  }

  private async periodo(
    m: Db,
    escolaId: string,
    inicioTexto: string,
    fimTexto?: string,
  ) {
    const inicio = instante(inicioTexto);
    const cfg = (
      await m.query<ConfiguracaoRow[]>(
        `SELECT c.duracao_aula_pratica_min AS "duracao",c.agendar_sem_pagamento_em_dia AS "permiteAtraso",id.fuso_horario AS "fuso" FROM escola_configuracao c JOIN escola_identidade id ON id.escola_id=c.escola_id WHERE c.escola_id=$1`,
        [escolaId],
      )
    )[0];
    if (!cfg)
      throw new NotFoundException('Configuração da escola não encontrada');
    const fim = fimTexto
      ? instante(fimTexto)
      : new Date(inicio.getTime() + Number(cfg.duracao) * 60_000);
    if (fim <= inicio)
      throw new UnprocessableEntityException(
        'Fim deve ser posterior ao início',
      );
    if (fim.getTime() - inicio.getTime() > 4 * 60 * 60_000)
      throw new UnprocessableEntityException('Aula excede quatro horas');
    const janela = await m.query<{ permitido: boolean }[]>(
      `SELECT NOT EXISTS (SELECT 1 FROM janela_aula_pratica WHERE escola_id=$1) OR EXISTS (
       SELECT 1 FROM janela_aula_pratica j WHERE j.escola_id=$1
       AND j.dia_semana=EXTRACT(ISODOW FROM ($2::timestamptz AT TIME ZONE $4))
       AND ($2::timestamptz AT TIME ZONE $4)::time>=j.hora_inicio
       AND ($3::timestamptz AT TIME ZONE $4)::date=($2::timestamptz AT TIME ZONE $4)::date
       AND ($3::timestamptz AT TIME ZONE $4)::time<=j.hora_fim) AS permitido`,
      [escolaId, inicio.toISOString(), fim.toISOString(), cfg.fuso],
    );
    if (!janela[0].permitido)
      throw new UnprocessableEntityException({
        codigo: 'FORA_DA_JANELA',
        message: 'Horário fora das janelas de aulas práticas',
      });
    return { inicio, fim, permiteAtraso: cfg.permiteAtraso };
  }

  private async pagamento(
    m: Db,
    matriculaId: string,
    escolaId: string,
    permiteAtraso: boolean,
  ) {
    if (permiteAtraso) return;
    const rows = await m.query<{ atraso: boolean }[]>(
      `SELECT EXISTS (SELECT 1 FROM vw_cobranca WHERE matricula_id=$1 AND escola_id=$2 AND situacao='EM_ATRASO') AS atraso`,
      [matriculaId, escolaId],
    );
    if (rows[0].atraso)
      throw new UnprocessableEntityException({
        codigo: 'PAGAMENTO_EM_ATRASO',
        message: 'Existem cobranças em atraso',
      });
  }

  private async semConflito(
    m: Db,
    escolaId: string,
    matriculaId: string,
    instrutorId: string,
    veiculoId: string,
    inicio: Date,
    fim: Date,
    ignorarId?: string,
  ) {
    const rows = await m.query<{ id: string }[]>(
      `SELECT id FROM aula_pratica WHERE escola_id=$1 AND estado<>'CANCELADA' AND id IS DISTINCT FROM $7::uuid AND inicio<$6 AND fim>$5 AND (matricula_id=$2 OR instrutor_id=$3 OR veiculo_id=$4) LIMIT 1`,
      [
        escolaId,
        matriculaId,
        instrutorId,
        veiculoId,
        inicio,
        fim,
        ignorarId ?? null,
      ],
    );
    if (rows.length)
      throw new ConflictException({
        codigo: 'CONFLITO_AGENDA',
        message: 'Instrutor, veículo ou estudante já ocupado neste horário',
      });
  }

  private conflitoBd(erro: unknown): never {
    if ((erro as { code?: string })?.code === '23P01')
      throw new ConflictException({
        codigo: 'CONFLITO_AGENDA',
        message: 'Horário ocupado',
      });
    throw erro;
  }

  async agendar(
    dto: AgendarAulaPraticaDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    if (instante(dto.inicio).getTime() < Date.now())
      throw new UnprocessableEntityException(
        'Não é possível agendar no passado',
      );
    try {
      return await this.db.transaction(async (m) => {
        await this.recursos(
          m,
          dto.matriculaId,
          dto.instrutorId,
          dto.veiculoId,
          actor,
          concessao,
        );
        const periodo = await this.periodo(
          m,
          actor.escolaId!,
          dto.inicio,
          dto.fim,
        );
        await this.pagamento(
          m,
          dto.matriculaId,
          actor.escolaId!,
          periodo.permiteAtraso,
        );
        await this.semConflito(
          m,
          actor.escolaId!,
          dto.matriculaId,
          dto.instrutorId,
          dto.veiculoId,
          periodo.inicio,
          periodo.fim,
        );
        const rows = await m.query<{ id: string }[]>(
          `INSERT INTO aula_pratica (escola_id,filial_id,matricula_id,instrutor_id,veiculo_id,inicio,fim,tipo,ponto_partida,criado_por) SELECT $1,filial_id,id,$3,$4,$5,$6,$7,$8,$9 FROM matricula WHERE id=$2 AND escola_id=$1 RETURNING id`,
          [
            actor.escolaId,
            dto.matriculaId,
            dto.instrutorId,
            dto.veiculoId,
            periodo.inicio,
            periodo.fim,
            dto.tipo ?? 'NORMAL',
            dto.pontoPartida ?? null,
            actor.id,
          ],
        );
        await this.audit(m, actor, 'AGENDAR', rows[0].id, dto);
        return { id: rows[0].id };
      });
    } catch (erro) {
      this.conflitoBd(erro);
    }
  }

  async remarcar(
    id: string,
    dto: RemarcarAulaPraticaDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    if (instante(dto.inicio).getTime() < Date.now())
      throw new UnprocessableEntityException(
        'Não é possível remarcar para o passado',
      );
    try {
      return await this.db.transaction(async (m) => {
        const atual = await this.own(id, actor, concessao, m, true);
        if (atual.estado !== 'AGENDADA')
          throw new ConflictException('Só é possível remarcar aulas agendadas');
        const instrutorId = dto.instrutorId ?? atual.instrutorId;
        const veiculoId = dto.veiculoId ?? atual.veiculoId;
        await this.recursos(
          m,
          atual.matriculaId,
          instrutorId,
          veiculoId,
          actor,
          concessao,
        );
        const periodo = await this.periodo(
          m,
          actor.escolaId!,
          dto.inicio,
          dto.fim,
        );
        await this.pagamento(
          m,
          atual.matriculaId,
          actor.escolaId!,
          periodo.permiteAtraso,
        );
        await this.semConflito(
          m,
          actor.escolaId!,
          atual.matriculaId,
          instrutorId,
          veiculoId,
          periodo.inicio,
          periodo.fim,
          id,
        );
        await m.query(
          `UPDATE aula_pratica SET inicio=$1,fim=$2,instrutor_id=$3,veiculo_id=$4,atualizado_em=now() WHERE id=$5 AND escola_id=$6`,
          [
            periodo.inicio,
            periodo.fim,
            instrutorId,
            veiculoId,
            id,
            actor.escolaId,
          ],
        );
        await this.audit(m, actor, 'REMARCAR', id, dto);
        return this.own(id, actor, concessao, m);
      });
    } catch (erro) {
      this.conflitoBd(erro);
    }
  }

  async cancelar(
    id: string,
    motivo: string | undefined,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.db.transaction(async (m) => {
      const atual = await this.own(id, actor, concessao, m, true);
      if (atual.estado !== 'AGENDADA')
        throw new ConflictException('Só é possível cancelar aulas agendadas');
      const horas = (new Date(atual.inicio).getTime() - Date.now()) / 3_600_000;
      const cfg = (
        await m.query<{ antecedencia: number }[]>(
          `SELECT antecedencia_cancelamento_horas AS antecedencia FROM escola_configuracao WHERE escola_id=$1`,
          [actor.escolaId],
        )
      )[0];
      if (horas < Number(cfg.antecedencia) && !motivo?.trim())
        throw new UnprocessableEntityException(
          'Motivo obrigatório para cancelamento tardio',
        );
      await m.query(
        `UPDATE aula_pratica SET estado='CANCELADA',cancelado_em=now(),cancelado_por=$1,motivo_cancelamento=$2,atualizado_em=now() WHERE id=$3 AND escola_id=$4`,
        [actor.id, motivo?.trim() ?? null, id, actor.escolaId],
      );
      await this.audit(m, actor, 'CANCELAR', id, { motivo });
      return this.own(id, actor, concessao, m);
    });
  }

  async finalizar(
    id: string,
    estado: 'REALIZADA' | 'FALTOU',
    dto: ConcluirAulaPraticaDto | undefined,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.db.transaction(async (m) => {
      const atual = await this.own(id, actor, concessao, m, true);
      if (atual.estado !== 'AGENDADA')
        throw new ConflictException('Aula já foi finalizada');
      if (
        estado === 'REALIZADA' &&
        dto?.kmInicial !== undefined &&
        dto?.kmFinal !== undefined &&
        dto.kmFinal < dto.kmInicial
      )
        throw new UnprocessableEntityException(
          'Quilometragem final anterior à inicial',
        );
      await m.query(
        `UPDATE aula_pratica SET estado=$1,km_inicial=$2,km_final=$3,observacoes=$4,atualizado_em=now() WHERE id=$5 AND escola_id=$6`,
        [
          estado,
          dto?.kmInicial ?? null,
          dto?.kmFinal ?? null,
          dto?.observacoes ?? null,
          id,
          actor.escolaId,
        ],
      );
      await this.audit(
        m,
        actor,
        estado === 'REALIZADA' ? 'CONCLUIR' : 'FALTA',
        id,
        dto ?? {},
      );
      return this.own(id, actor, concessao, m);
    });
  }

  async disponibilidade(
    q: DisponibilidadeQueryDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    const data = new Date(`${q.data}T00:00:00Z`);
    if (
      Number.isNaN(data.getTime()) ||
      data.toISOString().slice(0, 10) !== q.data
    )
      throw new UnprocessableEntityException('Data inválida');
    const params: unknown[] = [actor.escolaId, q.categoriaId, q.data];
    let scope = filtroFilial(params, concessao, 'i.filial_id');
    if (q.filialId) {
      params.push(q.filialId);
      scope += ` AND i.filial_id=$${params.length}`;
    }
    if (q.instrutorId) {
      params.push(q.instrutorId);
      scope += ` AND i.id=$${params.length}`;
    }
    if (q.veiculoId) {
      params.push(q.veiculoId);
      scope += ` AND v.id=$${params.length}`;
    }
    if (concessao?.escopo === 'PROPRIO') {
      params.push(actor.id);
      scope += ` AND i.utilizador_id=$${params.length}`;
    }
    return this.db.query<
      {
        inicio: Date;
        fim: Date;
        instrutorId: string;
        instrutorNome: string;
        veiculoId: string;
        veiculoPlaca: string;
        filialId: string;
      }[]
    >(
      `WITH cfg AS (SELECT c.duracao_aula_pratica_min AS duracao,id.fuso_horario AS fuso FROM escola_configuracao c JOIN escola_identidade id ON id.escola_id=c.escola_id WHERE c.escola_id=$1), slots AS (
         SELECT gs AS inicio,gs+(cfg.duracao||' minutes')::interval AS fim FROM cfg,
         generate_series(($3::date + time '06:00') AT TIME ZONE cfg.fuso,($3::date + time '20:00') AT TIME ZONE cfg.fuso,'30 minutes'::interval) gs
       )
       SELECT s.inicio,s.fim,i.id AS "instrutorId",i.nome_completo AS "instrutorNome",v.id AS "veiculoId",v.placa AS "veiculoPlaca",i.filial_id AS "filialId"
       FROM slots s JOIN instrutor i ON i.escola_id=$1 AND i.ativo=true AND i.eliminado_em IS NULL AND i.funcao IN ('PRATICO','AMBOS') AND (i.licenca_validade IS NULL OR i.licenca_validade>=s.inicio::date)
         AND EXISTS (SELECT 1 FROM instrutor_categoria ic WHERE ic.instrutor_id=i.id AND ic.categoria_id=$2)
       JOIN veiculo v ON v.escola_id=$1 AND v.filial_id=i.filial_id AND v.estado='DISPONIVEL' AND v.eliminado_em IS NULL AND (v.categoria_id IS NULL OR v.categoria_id=$2)
       JOIN cfg ON true
       WHERE s.inicio>now() AND (s.inicio AT TIME ZONE cfg.fuso)::date=$3::date AND (s.fim AT TIME ZONE cfg.fuso)::date=$3::date
         AND (NOT EXISTS (SELECT 1 FROM janela_aula_pratica WHERE escola_id=$1) OR EXISTS (SELECT 1 FROM janela_aula_pratica j WHERE j.escola_id=$1 AND j.dia_semana=EXTRACT(ISODOW FROM (s.inicio AT TIME ZONE cfg.fuso)) AND (s.inicio AT TIME ZONE cfg.fuso)::time>=j.hora_inicio AND (s.fim AT TIME ZONE cfg.fuso)::time<=j.hora_fim))
         AND NOT EXISTS (SELECT 1 FROM aula_pratica a WHERE a.estado<>'CANCELADA' AND a.inicio<s.fim AND a.fim>s.inicio AND (a.instrutor_id=i.id OR a.veiculo_id=v.id))${scope}
       ORDER BY s.inicio,i.nome_completo,v.placa LIMIT 100`,
      params,
    );
  }
}
