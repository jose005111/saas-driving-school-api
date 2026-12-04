import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { filtroFilial, metaPaginacao } from '../../common/db/consulta';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import { estudanteProprio } from '../../common/tenant/propriedade';
import { Concessao } from '../acesso/resolver-permissoes';
import {
  CancelarSessaoDto,
  CriarSessaoDto,
  EditarSessaoDto,
  InscreverExameDto,
  ResultadoExameDto,
  SessoesQueryDto,
  InscricoesQueryDto,
} from './dto/exames.dto';
import { ElegibilidadeService } from './elegibilidade.service';

type Actor = UtilizadorAutenticado;
type Db = DataSource | EntityManager;

export interface SessaoRow {
  id: string;
  filialId: string | null;
  categoriaId: string;
  tipo: 'TEORICO' | 'PRATICO';
  dataExame: string;
  estado: string;
  vagas: number | null;
  notaMaxima: string | null;
  notaMinimaAprovacao: string | null;
}
export interface InscricaoRow {
  id: string;
  sessaoExameId: string;
  matriculaId: string;
  cobrancaId: string | null;
  estado: string;
  resultado: string;
  nota: string | null;
  sessaoEstado: string;
  tipo: string;
  dataExame: string;
  filialId: string;
  estudanteId: string;
}

const camposSessao = `s.id,s.filial_id AS "filialId",s.categoria_id AS "categoriaId",c.codigo AS "categoriaCodigo",c.nome AS "categoriaNome",s.tipo,s.data_exame AS "dataExame",s.hora,s.local,s.entidade_examinadora AS "entidadeExaminadora",s.vagas,s.estado,s.observacoes,s.criado_em AS "criadoEm",(SELECT cfg.nota_maxima FROM escola_configuracao cfg WHERE cfg.escola_id=s.escola_id) AS "notaMaxima",(SELECT cfg.nota_minima_aprovacao FROM escola_configuracao cfg WHERE cfg.escola_id=s.escola_id) AS "notaMinimaAprovacao",(SELECT COUNT(*)::int FROM inscricao_exame i WHERE i.sessao_exame_id=s.id AND i.estado<>'CANCELADO') AS "ocupadas"`;
const camposInscricao = `i.id,i.sessao_exame_id AS "sessaoExameId",i.matricula_id AS "matriculaId",i.cobranca_id AS "cobrancaId",i.tentativa,i.taxa_valor AS "taxaValor",i.estado,i.resultado,i.nota,i.observacoes,i.criado_em AS "criadoEm",m.codigo AS "matriculaCodigo",m.filial_id AS "filialId",m.estudante_id AS "estudanteId",e.nome_completo AS "estudanteNome",s.estado AS "sessaoEstado",s.tipo,s.data_exame AS "dataExame"`;
const joinsInscricao = `FROM inscricao_exame i JOIN sessao_exame s ON s.id=i.sessao_exame_id AND s.escola_id=i.escola_id JOIN matricula m ON m.id=i.matricula_id AND m.escola_id=i.escola_id JOIN estudante e ON e.id=m.estudante_id AND e.escola_id=i.escola_id`;

function validarData(valor: string) {
  const data = new Date(`${valor}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor)
    throw new UnprocessableEntityException('Data de exame inválida');
}

@Injectable()
export class ExamesService {
  constructor(
    private readonly db: DataSource,
    private readonly elegibilidade: ElegibilidadeService,
  ) {}

  private async audit(
    m: EntityManager,
    actor: Actor,
    acao: string,
    entidade: string,
    id: string,
    dados: object,
  ) {
    await m.query(
      `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,dados_depois) VALUES ($1,$2,$3,$4,$5,$6)`,
      [actor.escolaId, actor.id, acao, entidade, id, JSON.stringify(dados)],
    );
  }

  private escopoSessao(params: unknown[], actor: Actor, concessao?: Concessao) {
    if (concessao?.escopo === 'PROPRIO') {
      params.push(actor.id);
      return ` AND EXISTS (SELECT 1 FROM inscricao_exame ie JOIN matricula me ON me.id=ie.matricula_id JOIN estudante ee ON ee.id=me.estudante_id WHERE ie.sessao_exame_id=s.id AND ie.estado<>'CANCELADO' AND ee.utilizador_id=$${params.length})`;
    }
    if (concessao?.escopo === 'FILIAL') {
      if (!concessao.filiais?.length) return ' AND 1=0';
      params.push(concessao.filiais);
      return ` AND (s.filial_id IS NULL OR s.filial_id=ANY($${params.length}))`;
    }
    return '';
  }

  private async sessao(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    manager: Db = this.db,
    lock = false,
  ): Promise<SessaoRow> {
    const params: unknown[] = [id, actor.escolaId];
    const rows = await manager.query<SessaoRow[]>(
      `SELECT ${camposSessao} FROM sessao_exame s JOIN categoria_carta c ON c.id=s.categoria_id AND c.escola_id=s.escola_id WHERE s.id=$1 AND s.escola_id=$2 AND s.eliminado_em IS NULL${this.escopoSessao(params, actor, concessao)}${lock ? ' FOR UPDATE OF s' : ''}`,
      params,
    );
    if (!rows.length) throw new NotFoundException('Sessão não encontrada');
    return rows[0];
  }

  private escopoInscricao(
    params: unknown[],
    actor: Actor,
    concessao?: Concessao,
  ) {
    let sql = filtroFilial(params, concessao, 'm.filial_id');
    if (concessao?.escopo === 'PROPRIO') {
      params.push(actor.id);
      sql += ` AND e.utilizador_id=$${params.length}`;
    }
    return sql;
  }

  private async inscricao(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    manager: Db = this.db,
    lock = false,
  ): Promise<InscricaoRow> {
    const params: unknown[] = [id, actor.escolaId];
    const rows = await manager.query<InscricaoRow[]>(
      `SELECT ${camposInscricao} ${joinsInscricao} WHERE i.id=$1 AND i.escola_id=$2${this.escopoInscricao(params, actor, concessao)}${lock ? ' FOR UPDATE OF i' : ''}`,
      params,
    );
    if (!rows.length) throw new NotFoundException('Inscrição não encontrada');
    return rows[0];
  }

  private async bloquearSessaoDaInscricao(
    m: EntityManager,
    id: string,
    actor: Actor,
  ) {
    await m.query(
      `SELECT s.id FROM sessao_exame s JOIN inscricao_exame i ON i.sessao_exame_id=s.id AND i.escola_id=s.escola_id WHERE i.id=$1 AND i.escola_id=$2 FOR UPDATE OF s`,
      [id, actor.escolaId],
    );
  }

  async listarSessoes(q: SessoesQueryDto, actor: Actor, concessao?: Concessao) {
    if (q.de) validarData(q.de);
    if (q.ate) validarData(q.ate);
    if (q.de && q.ate && q.de > q.ate)
      throw new UnprocessableEntityException('Intervalo de datas inválido');
    const params: unknown[] = [actor.escolaId];
    let where = `WHERE s.escola_id=$1 AND s.eliminado_em IS NULL${this.escopoSessao(params, actor, concessao)}`;
    for (const [col, value, op] of [
      ['s.tipo', q.tipo, '='],
      ['s.categoria_id', q.categoriaId, '='],
      ['s.filial_id', q.filialId, '='],
      ['s.data_exame', q.de, '>='],
      ['s.data_exame', q.ate, '<='],
      ['s.estado', q.estado, '='],
    ] as const) {
      if (value === undefined) continue;
      params.push(value);
      where += ` AND ${col}${op}$${params.length}`;
    }
    const [contagem] = await this.db.query<{ total: string }[]>(
      `SELECT COUNT(*) AS total FROM sessao_exame s ${where}`,
      params,
    );
    const data = await this.db.query<SessaoRow[]>(
      `SELECT ${camposSessao} FROM sessao_exame s JOIN categoria_carta c ON c.id=s.categoria_id AND c.escola_id=s.escola_id ${where} ORDER BY s.data_exame DESC,s.id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, q.limit, (q.page - 1) * q.limit],
    );
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(contagem.total)),
    };
  }

  detalheSessao(id: string, actor: Actor, concessao?: Concessao) {
    return this.sessao(id, actor, concessao);
  }

  private async validarReferencias(
    m: Db,
    dto: CriarSessaoDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    validarData(dto.dataExame);
    const categorias = await m.query<{ id: string }[]>(
      `SELECT id FROM categoria_carta WHERE id=$1 AND escola_id=$2 AND ativa=true AND eliminado_em IS NULL`,
      [dto.categoriaId, actor.escolaId],
    );
    if (!categorias.length)
      throw new NotFoundException('Categoria não encontrada');
    if (dto.filialId) {
      const filiais = await m.query<{ id: string }[]>(
        `SELECT id FROM filial WHERE id=$1 AND escola_id=$2 AND ativa=true AND eliminado_em IS NULL`,
        [dto.filialId, actor.escolaId],
      );
      if (!filiais.length) throw new NotFoundException('Filial não encontrada');
    }
    if (concessao) {
      if (!dto.filialId && concessao.escopo !== 'ESCOLA')
        throw new NotFoundException('Filial não encontrada');
      if (dto.filialId) garantirEscopoEscrita(concessao, dto.filialId, false);
    }
  }

  private garantirSessaoEscrita(sessao: SessaoRow, concessao?: Concessao) {
    if (!concessao || concessao.escopo === 'ESCOLA') return;
    if (!sessao.filialId) throw new NotFoundException('Sessão não encontrada');
    garantirEscopoEscrita(concessao, sessao.filialId, false);
  }

  async criarSessao(dto: CriarSessaoDto, actor: Actor, concessao?: Concessao) {
    return this.db.transaction(async (m) => {
      await this.validarReferencias(m, dto, actor, concessao);
      const [row] = await m.query<{ id: string }[]>(
        `INSERT INTO sessao_exame (escola_id,filial_id,categoria_id,tipo,data_exame,hora,local,entidade_examinadora,vagas,observacoes,criado_por) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [
          actor.escolaId,
          dto.filialId ?? null,
          dto.categoriaId,
          dto.tipo,
          dto.dataExame,
          dto.hora ?? null,
          dto.local ?? null,
          dto.entidadeExaminadora ?? null,
          dto.vagas ?? null,
          dto.observacoes ?? null,
          actor.id,
        ],
      );
      await this.audit(
        m,
        actor,
        'sessao_exame.criada',
        'sessao_exame',
        row.id,
        dto,
      );
      return { id: row.id };
    });
  }

  async editarSessao(
    id: string,
    dto: EditarSessaoDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.db.transaction(async (m) => {
      const atual = await this.sessao(id, actor, concessao, m, true);
      this.garantirSessaoEscrita(atual, concessao);
      if (atual.estado !== 'AGENDADA')
        throw new ConflictException({
          codigo: 'SESSAO_ESTADO_INVALIDO',
          message: 'Só se pode editar uma sessão agendada',
        });
      await this.validarReferencias(
        m,
        {
          categoriaId: dto.categoriaId ?? atual.categoriaId,
          filialId: dto.filialId ?? atual.filialId ?? undefined,
          tipo: dto.tipo ?? atual.tipo,
          dataExame: dto.dataExame ?? String(atual.dataExame).slice(0, 10),
        },
        actor,
        concessao,
      );
      const [ocupacao] = await m.query<{ total: string }[]>(
        `SELECT COUNT(*) AS total FROM inscricao_exame WHERE sessao_exame_id=$1 AND estado<>'CANCELADO'`,
        [id],
      );
      if (dto.vagas !== undefined && dto.vagas < Number(ocupacao.total))
        throw new UnprocessableEntityException(
          'Vagas inferiores às inscrições atuais',
        );
      if (
        Number(ocupacao.total) &&
        ((dto.categoriaId && dto.categoriaId !== atual.categoriaId) ||
          (dto.tipo && dto.tipo !== atual.tipo) ||
          (dto.filialId && dto.filialId !== atual.filialId))
      )
        throw new ConflictException(
          'Não é possível alterar categoria, tipo ou filial com inscrições',
        );
      if (dto.estado === 'REALIZADA') {
        const pendentes = await m.query<{ id: string }[]>(
          `SELECT id FROM inscricao_exame WHERE sessao_exame_id=$1 AND escola_id=$2 AND estado='INSCRITO' LIMIT 1`,
          [id, actor.escolaId],
        );
        if (pendentes.length)
          throw new ConflictException(
            'Registe a presença de todas as inscrições antes de concluir a sessão',
          );
      }
      await m.query(
        `UPDATE sessao_exame SET categoria_id=COALESCE($3,categoria_id),filial_id=COALESCE($4,filial_id),tipo=COALESCE($5,tipo),data_exame=COALESCE($6,data_exame),hora=COALESCE($7,hora),local=COALESCE($8,local),entidade_examinadora=COALESCE($9,entidade_examinadora),vagas=COALESCE($10,vagas),observacoes=COALESCE($11,observacoes),estado=COALESCE($12,estado),atualizado_em=now() WHERE id=$1 AND escola_id=$2`,
        [
          id,
          actor.escolaId,
          dto.categoriaId ?? null,
          dto.filialId ?? null,
          dto.tipo ?? null,
          dto.dataExame ?? null,
          dto.hora ?? null,
          dto.local ?? null,
          dto.entidadeExaminadora ?? null,
          dto.vagas ?? null,
          dto.observacoes ?? null,
          dto.estado ?? null,
        ],
      );
      await this.audit(
        m,
        actor,
        'sessao_exame.editada',
        'sessao_exame',
        id,
        dto,
      );
      return { id };
    });
  }

  private async anularCobranca(
    m: EntityManager,
    cobrancaId: string | null,
    actor: Actor,
    motivo: string,
  ) {
    if (!cobrancaId) return;
    const pagos = await m.query<{ id: string }[]>(
      `SELECT p.id FROM pagamento p JOIN pagamento_alocacao a ON a.pagamento_id=p.id WHERE a.cobranca_id=$1 AND p.estado='CONFIRMADO' LIMIT 1`,
      [cobrancaId],
    );
    if (pagos.length)
      throw new ConflictException({
        codigo: 'COBRANCA_COM_PAGAMENTOS',
        message: 'Anule o pagamento da taxa antes de cancelar a inscrição',
      });
    await m.query(
      `UPDATE cobranca SET estado='ANULADA',anulada_em=now(),anulada_por=$2,motivo_anulacao=$3,atualizado_em=now() WHERE id=$1 AND escola_id=$4 AND estado='ABERTA'`,
      [cobrancaId, actor.id, motivo, actor.escolaId],
    );
  }

  async cancelarSessao(
    id: string,
    dto: CancelarSessaoDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.db.transaction(async (m) => {
      const sessao = await this.sessao(id, actor, concessao, m, true);
      this.garantirSessaoEscrita(sessao, concessao);
      if (sessao.estado !== 'AGENDADA')
        throw new ConflictException({
          codigo: 'SESSAO_ESTADO_INVALIDO',
          message: 'A sessão não está agendada',
        });
      const inscricoes = await m.query<
        { id: string; cobrancaId: string | null }[]
      >(
        `SELECT id,cobranca_id AS "cobrancaId" FROM inscricao_exame WHERE sessao_exame_id=$1 AND escola_id=$2 AND estado='INSCRITO' FOR UPDATE`,
        [id, actor.escolaId],
      );
      const resultados = await m.query<{ id: string }[]>(
        `SELECT id FROM inscricao_exame WHERE sessao_exame_id=$1 AND escola_id=$2 AND estado IN ('PRESENTE','FALTOU') LIMIT 1`,
        [id, actor.escolaId],
      );
      if (resultados.length)
        throw new ConflictException(
          'A sessão já tem presenças ou resultados registados',
        );
      for (const inscricao of inscricoes)
        await this.anularCobranca(m, inscricao.cobrancaId, actor, dto.motivo);
      await m.query(
        `UPDATE inscricao_exame SET estado='CANCELADO',atualizado_em=now() WHERE sessao_exame_id=$1 AND escola_id=$2 AND estado='INSCRITO'`,
        [id, actor.escolaId],
      );
      await m.query(
        `UPDATE sessao_exame SET estado='CANCELADA',observacoes=concat_ws(E'\n',observacoes,$3),atualizado_em=now() WHERE id=$1 AND escola_id=$2`,
        [id, actor.escolaId, dto.motivo],
      );
      await this.audit(
        m,
        actor,
        'sessao_exame.cancelada',
        'sessao_exame',
        id,
        dto,
      );
      return { id, estado: 'CANCELADA' };
    });
  }

  async listarInscricoes(
    id: string,
    q: InscricoesQueryDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.sessao(id, actor, concessao);
    const params: unknown[] = [id, actor.escolaId];
    const where = `WHERE i.sessao_exame_id=$1 AND i.escola_id=$2${this.escopoInscricao(params, actor, concessao)}`;
    const [contagem] = await this.db.query<{ total: string }[]>(
      `SELECT COUNT(*) AS total ${joinsInscricao} ${where}`,
      params,
    );
    const data = await this.db.query<InscricaoRow[]>(
      `SELECT ${camposInscricao} ${joinsInscricao} ${where} ORDER BY i.criado_em DESC,i.id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, q.limit, (q.page - 1) * q.limit],
    );
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(contagem.total)),
    };
  }

  async inscrever(
    id: string,
    dto: InscreverExameDto,
    actor: Actor,
    concessao?: Concessao,
    concessaoGerir?: Concessao,
  ) {
    if (dto.forcar && !concessaoGerir)
      throw new ForbiddenException({
        codigo: 'SEM_PERMISSAO',
        message: 'Forçar inscrição exige exame:gerir',
      });
    return this.db.transaction(async (m) => {
      const sessao = await this.sessao(id, actor, undefined, m, true);
      if (sessao.estado !== 'AGENDADA')
        throw new ConflictException({
          codigo: 'SESSAO_ESTADO_INVALIDO',
          message: 'A sessão não está agendada',
        });
      const [matricula] = await m.query<
        {
          id: string;
          filialId: string;
          categoriaId: string;
          estudanteId: string;
          incluiTaxas: boolean;
        }[]
      >(
        `SELECT m.id,m.filial_id AS "filialId",m.categoria_id AS "categoriaId",m.estudante_id AS "estudanteId",COALESCE(p.inclui_taxas_exame,false) AS "incluiTaxas" FROM matricula m LEFT JOIN pacote p ON p.id=m.pacote_id WHERE m.id=$1 AND m.escola_id=$2 AND m.eliminado_em IS NULL`,
        [dto.matriculaId, actor.escolaId],
      );
      if (!matricula) throw new NotFoundException('Matrícula não encontrada');
      const proprio =
        concessao?.escopo === 'PROPRIO' &&
        (await estudanteProprio(m, matricula.estudanteId, actor.id));
      if (concessao)
        garantirEscopoEscrita(concessao, matricula.filialId, !!proprio);
      if (dto.forcar && concessaoGerir)
        garantirEscopoEscrita(concessaoGerir, matricula.filialId, false);
      if (sessao.filialId && sessao.filialId !== matricula.filialId)
        throw new UnprocessableEntityException({
          codigo: 'FILIAL_INCOMPATIVEL',
          message: 'A sessão pertence a outra filial',
        });
      if (sessao.categoriaId !== matricula.categoriaId)
        throw new UnprocessableEntityException({
          codigo: 'CATEGORIA_INCOMPATIVEL',
          message: 'A sessão pertence a outra categoria',
        });
      const [ocupacao] = await m.query<{ total: string }[]>(
        `SELECT COUNT(*) AS total FROM inscricao_exame WHERE sessao_exame_id=$1 AND estado<>'CANCELADO'`,
        [id],
      );
      if (
        sessao.vagas !== null &&
        Number(ocupacao.total) >= Number(sessao.vagas)
      )
        throw new ConflictException({
          codigo: 'SESSAO_SEM_VAGAS',
          message: 'A sessão não tem vagas',
        });
      const existente = await m.query<{ id: string }[]>(
        `SELECT id FROM inscricao_exame WHERE sessao_exame_id=$1 AND matricula_id=$2`,
        [id, dto.matriculaId],
      );
      if (existente.length)
        throw new ConflictException({
          codigo: 'EXAME_JA_INSCRITO',
          message: 'A matrícula já foi inscrita nesta sessão',
        });
      const elegibilidade = await this.elegibilidade.verificar(
        dto.matriculaId,
        sessao.tipo,
        actor,
        concessao,
        m,
      );
      if (!elegibilidade.elegivel && !dto.forcar)
        throw new UnprocessableEntityException({
          codigo: 'INELEGIVEL_EXAME',
          message: 'O estudante ainda não cumpre os requisitos para este exame',
          detalhes: { bloqueios: elegibilidade.bloqueios },
        });
      const [tentativa] = await m.query<{ total: string }[]>(
        `SELECT COUNT(*) AS total FROM inscricao_exame i JOIN sessao_exame s ON s.id=i.sessao_exame_id WHERE i.matricula_id=$1 AND s.tipo=$2 AND (i.resultado='REPROVADO' OR i.estado='FALTOU')`,
        [dto.matriculaId, sessao.tipo],
      );
      const codigoTaxa = `EXAME_${sessao.tipo}`;
      const [taxaDaMatricula] =
        matricula.incluiTaxas || Number(tentativa.total) > 0
          ? []
          : await m.query<{ id: string }[]>(
              `SELECT c.id FROM cobranca c JOIN servico_cobravel sc ON sc.id=c.servico_id AND sc.escola_id=c.escola_id WHERE c.escola_id=$1 AND c.matricula_id=$2 AND c.origem='MATRICULA' AND c.estado='ABERTA' AND sc.codigo=$3 LIMIT 1`,
              [actor.escolaId, dto.matriculaId, codigoTaxa],
            );
      const [servicoTaxa] =
        matricula.incluiTaxas || taxaDaMatricula
          ? []
          : await m.query<{ id: string; nome: string; valor: string }[]>(
              `SELECT id,nome,valor FROM servico_cobravel WHERE escola_id=$1 AND codigo=$2 AND tipo='TAXA_EXAME' AND ativo=true AND eliminado_em IS NULL`,
              [actor.escolaId, codigoTaxa],
            );
      if (!matricula.incluiTaxas && !taxaDaMatricula && !servicoTaxa)
        throw new UnprocessableEntityException({
          codigo: 'SERVICO_TAXA_EXAME_NAO_CONFIGURADO',
          message: `Cadastre o serviço EXAME_${sessao.tipo} no Financeiro antes de inscrever`,
        });
      const taxa =
        matricula.incluiTaxas || taxaDaMatricula ? '0.00' : servicoTaxa.valor;
      let cobrancaId: string | null = null;
      if (Number(taxa) > 0) {
        const [cobranca] = await m.query<{ id: string }[]>(
          `INSERT INTO cobranca (escola_id,filial_id,estudante_id,matricula_id,servico_id,origem,tipo,descricao,valor,data_vencimento,criado_por) VALUES ($1,$2,$3,$4,$5,'EXAME','TAXA_EXAME',$6,$7,$8,$9) RETURNING id`,
          [
            actor.escolaId,
            matricula.filialId,
            matricula.estudanteId,
            dto.matriculaId,
            servicoTaxa.id,
            servicoTaxa.nome,
            taxa,
            sessao.dataExame,
            actor.id,
          ],
        );
        cobrancaId = cobranca.id;
      }
      const [inscricao] = await m.query<{ id: string }[]>(
        `INSERT INTO inscricao_exame (escola_id,sessao_exame_id,matricula_id,cobranca_id,tentativa,taxa_valor,registado_por) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [
          actor.escolaId,
          id,
          dto.matriculaId,
          cobrancaId,
          Number(tentativa.total) + 1,
          taxa,
          actor.id,
        ],
      );
      await this.audit(
        m,
        actor,
        'inscricao_exame.criada',
        'inscricao_exame',
        inscricao.id,
        dto,
      );
      return {
        id: inscricao.id,
        tentativa: Number(tentativa.total) + 1,
        cobrancaId,
      };
    });
  }

  async resultado(
    id: string,
    dto: ResultadoExameDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    return this.db.transaction(async (m) => {
      await this.bloquearSessaoDaInscricao(m, id, actor);
      const atual = await this.inscricao(id, actor, concessao, m, true);
      if (atual.sessaoEstado === 'CANCELADA' || atual.estado === 'CANCELADO')
        throw new ConflictException({
          codigo: 'INSCRICAO_ESTADO_INVALIDO',
          message: 'A inscrição está cancelada',
        });
      if (dto.estado === 'INSCRITO' && atual.estado !== 'INSCRITO')
        throw new ConflictException({
          codigo: 'INSCRICAO_ESTADO_INVALIDO',
          message: 'Uma presença registada não pode voltar a inscrito',
        });
      if (dto.estado !== 'PRESENTE' && dto.nota != null)
        throw new UnprocessableEntityException(
          'Só uma inscrição presente pode ter nota',
        );
      const nota =
        dto.estado === 'PRESENTE'
          ? dto.nota === undefined
            ? atual.nota
            : dto.nota
          : null;
      const [configuracao] = await m.query<
        { minima: string; maxima: string }[]
      >(
        `SELECT nota_minima_aprovacao AS minima,nota_maxima AS maxima FROM escola_configuracao WHERE escola_id=$1`,
        [actor.escolaId],
      );
      if (!configuracao)
        throw new UnprocessableEntityException(
          'Configure as notas da escola antes de registar resultados',
        );
      if (
        nota !== null &&
        (!/^\d{1,3}(\.\d{1,2})?$/.test(nota) ||
          Number(nota) > Number(configuracao.maxima))
      )
        throw new UnprocessableEntityException({
          codigo: 'NOTA_INVALIDA',
          message: `A nota deve estar entre 0 e ${configuracao.maxima}`,
        });
      const resultado =
        nota === null
          ? 'PENDENTE'
          : Number(nota) >= Number(configuracao.minima)
            ? 'APROVADO'
            : 'REPROVADO';
      if (dto.resultado && dto.resultado !== resultado)
        throw new UnprocessableEntityException({
          codigo: 'RESULTADO_NOTA_INCOERENTE',
          message: 'O resultado tem de corresponder à nota',
        });
      if (atual.resultado === 'APROVADO' && resultado !== 'APROVADO') {
        if (atual.tipo === 'TEORICO') {
          const praticos = await m.query<{ id: string }[]>(
            `SELECT i.id FROM inscricao_exame i JOIN sessao_exame s ON s.id=i.sessao_exame_id WHERE i.matricula_id=$1 AND s.tipo='PRATICO' AND i.resultado='APROVADO' LIMIT 1`,
            [atual.matriculaId],
          );
          if (praticos.length)
            throw new ConflictException(
              'Já existe aprovação no exame prático para esta matrícula',
            );
        } else {
          const outros = await m.query<{ id: string }[]>(
            `SELECT i.id FROM inscricao_exame i JOIN sessao_exame s ON s.id=i.sessao_exame_id WHERE i.matricula_id=$1 AND i.id<>$2 AND s.tipo='PRATICO' AND i.resultado='APROVADO' LIMIT 1`,
            [atual.matriculaId, id],
          );
          if (!outros.length) {
            const processo = await m.query<{ estado: string }[]>(
              `SELECT estado FROM processo_carta WHERE matricula_id=$1 AND escola_id=$2 FOR UPDATE`,
              [atual.matriculaId, actor.escolaId],
            );
            if (processo.length && processo[0].estado !== 'EM_PREPARACAO')
              throw new ConflictException(
                'O processo da carta já avançou; corrija-o antes de alterar a nota',
              );
          }
        }
      }
      await m.query(
        `UPDATE inscricao_exame SET estado=$3,resultado=$4,nota=$5,observacoes=COALESCE($6,observacoes),registado_por=$7,atualizado_em=now() WHERE id=$1 AND escola_id=$2`,
        [
          id,
          actor.escolaId,
          dto.estado,
          resultado,
          nota,
          dto.observacoes ?? null,
          actor.id,
        ],
      );
      if (atual.tipo === 'PRATICO' && resultado === 'APROVADO')
        await m.query(
          `INSERT INTO processo_carta (escola_id,matricula_id,estado,atualizado_por) VALUES ($1,$2,'EM_PREPARACAO',$3) ON CONFLICT (matricula_id) DO NOTHING`,
          [actor.escolaId, atual.matriculaId, actor.id],
        );
      if (
        atual.tipo === 'PRATICO' &&
        atual.resultado === 'APROVADO' &&
        resultado !== 'APROVADO'
      )
        await m.query(
          `DELETE FROM processo_carta WHERE matricula_id=$1 AND escola_id=$2 AND estado='EM_PREPARACAO' AND NOT EXISTS (SELECT 1 FROM inscricao_exame i JOIN sessao_exame s ON s.id=i.sessao_exame_id WHERE i.matricula_id=$1 AND s.tipo='PRATICO' AND i.resultado='APROVADO')`,
          [atual.matriculaId, actor.escolaId],
        );
      await this.audit(
        m,
        actor,
        'inscricao_exame.resultado',
        'inscricao_exame',
        id,
        dto,
      );
      return { id, estado: dto.estado, resultado, nota };
    });
  }

  async cancelarInscricao(id: string, actor: Actor, concessao?: Concessao) {
    return this.db.transaction(async (m) => {
      await this.bloquearSessaoDaInscricao(m, id, actor);
      const atual = await this.inscricao(id, actor, concessao, m, true);
      if (atual.estado !== 'INSCRITO' || atual.sessaoEstado !== 'AGENDADA')
        throw new ConflictException({
          codigo: 'INSCRICAO_ESTADO_INVALIDO',
          message: 'Só inscrições agendadas podem ser canceladas',
        });
      await this.anularCobranca(
        m,
        atual.cobrancaId,
        actor,
        'Inscrição em exame cancelada',
      );
      await m.query(
        `UPDATE inscricao_exame SET estado='CANCELADO',atualizado_em=now() WHERE id=$1 AND escola_id=$2`,
        [id, actor.escolaId],
      );
      await this.audit(
        m,
        actor,
        'inscricao_exame.cancelada',
        'inscricao_exame',
        id,
        {},
      );
      return { id, estado: 'CANCELADO' };
    });
  }
}
