import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { detectarAnexo } from '../../common/utils/anexo';
import { STORAGE_PORT } from '../../infra/storage/storage.port';
import type { StoragePort } from '../../infra/storage/storage.port';
import { filtroFilial, metaPaginacao } from '../../common/db/consulta';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import { estudanteProprio } from '../../common/tenant/propriedade';
import { Concessao } from '../acesso/resolver-permissoes';
import {
  AnularDto,
  CobrancasQueryDto,
  CriarCobrancaDto,
  CriarDespesaDto,
  DespesasQueryDto,
  EditarDespesaDto,
  EditarServicoDto,
  PagamentosQueryDto,
  RegistarPagamentoDto,
  RelatorioAnualQueryDto,
  ResumoQueryDto,
  ServicosQueryDto,
  CriarServicoDto,
} from './dto/financeiro.dto';

type Actor = UtilizadorAutenticado;
type Db = DataSource | EntityManager;
type Cobranca = {
  id: string;
  filialId: string;
  estudanteId: string;
  matriculaId: string | null;
  estado: string;
  valor: string;
  valorPago: string;
  saldo: string;
  situacao: string;
};
type Pagamento = {
  id: string;
  filialId: string;
  estudanteId: string;
  estado: string;
  valorTotal: string;
  numero: string;
  metodo: string;
  referenciaExterna: string | null;
  idempotencyKey: string | null;
  temComprovativo: boolean;
};
const camposC = `c.id,c.filial_id AS "filialId",c.estudante_id AS "estudanteId",c.matricula_id AS "matriculaId",c.tipo,c.descricao,c.numero_prestacao AS "numeroPrestacao",c.total_prestacoes AS "totalPrestacoes",c.valor,c.data_vencimento AS "dataVencimento",c.estado,c.valor_pago AS "valorPago",c.saldo,c.situacao`;
const camposP = `p.id,p.filial_id AS "filialId",p.estudante_id AS "estudanteId",p.numero,p.valor_total AS "valorTotal",p.metodo,p.referencia_externa AS "referenciaExterna",p.data_pagamento AS "dataPagamento",p.estado,p.idempotency_key AS "idempotencyKey",p.observacoes,(p.comprovativo_key IS NOT NULL) AS "temComprovativo"`;
const camposD = `d.id,d.filial_id AS "filialId",d.veiculo_id AS "veiculoId",d.categoria,d.descricao,d.valor,d.data_despesa AS "dataDespesa",d.fornecedor`;
function cents(v: string): number {
  const [a, b = ''] = v.split('.');
  return Number(a) * 100 + Number(b.padEnd(2, '0'));
}
function money(v: number): string {
  return `${v < 0 ? '-' : ''}${Math.floor(Math.abs(v) / 100)}.${String(Math.abs(v) % 100).padStart(2, '0')}`;
}
function positive(v: string) {
  if (!Number.isSafeInteger(cents(v)) || cents(v) <= 0)
    throw new UnprocessableEntityException('O valor deve ser maior que zero');
}
function validDate(v: string) {
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v)
    throw new UnprocessableEntityException('Data inválida');
}

@Injectable()
export class FinanceiroService {
  constructor(
    private readonly db: DataSource,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  private scope(
    p: unknown[],
    a: Actor,
    c: Concessao | undefined,
    alias: string,
    studentColumn?: string,
  ) {
    let sql = filtroFilial(p, c, `${alias}.filial_id`);
    if (c?.escopo === 'PROPRIO') {
      if (!studentColumn) return sql + ' AND 1=0';
      p.push(a.id);
      sql += ` AND EXISTS (SELECT 1 FROM estudante es WHERE es.id=${studentColumn} AND es.utilizador_id=$${p.length})`;
    }
    return sql;
  }
  private async canWrite(
    m: Db,
    a: Actor,
    c: Concessao | undefined,
    filialId: string,
    studentId?: string,
  ) {
    if (!c) throw new NotFoundException('Registo não encontrado');
    garantirEscopoEscrita(
      c,
      filialId,
      studentId ? await estudanteProprio(m, studentId, a.id) : false,
    );
  }
  private async list<T>(
    table: string,
    fields: string,
    where: string,
    p: unknown[],
    q: { page: number; limit: number },
    order: string,
  ): Promise<{ data: T[]; meta: ReturnType<typeof metaPaginacao> }> {
    const [count] = await this.db.query<{ total: string }[]>(
      `SELECT count(*)::int AS total FROM ${table} WHERE ${where}`,
      p,
    );
    const data = await this.db.query<T[]>(
      `SELECT ${fields} FROM ${table} WHERE ${where} ORDER BY ${order} LIMIT $${p.length + 1} OFFSET $${p.length + 2}`,
      [...p, q.limit, (q.page - 1) * q.limit],
    );
    return { data, meta: metaPaginacao(q.page, q.limit, Number(count.total)) };
  }
  private async audit(
    m: EntityManager,
    a: Actor,
    action: string,
    entity: string,
    id: string,
  ) {
    await m.query(
      `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id) VALUES ($1,$2,$3,$4,$5)`,
      [a.escolaId, a.id, action, entity, id],
    );
  }
  async listarServicos(q: ServicosQueryDto, a: Actor) {
    const p: unknown[] = [a.escolaId];
    let where = 's.escola_id=$1 AND s.eliminado_em IS NULL';
    if (q.tipo) {
      p.push(q.tipo);
      where += ` AND s.tipo=$${p.length}`;
    }
    if (q.ativo) {
      p.push(q.ativo === 'true');
      where += ` AND s.ativo=$${p.length}`;
    }
    if (q.search?.trim()) {
      p.push(`%${q.search.trim()}%`);
      where += ` AND (s.nome ILIKE $${p.length} OR s.codigo ILIKE $${p.length})`;
    }
    return this.list<{
      id: string;
      codigo: string;
      nome: string;
      tipo: string;
      valor: string;
      ativo: boolean;
      cobrarNaMatricula: boolean;
    }>(
      'servico_cobravel s',
      's.id,s.codigo,s.nome,s.tipo,s.valor,s.ativo,s.cobrar_na_matricula AS "cobrarNaMatricula"',
      where,
      p,
      q,
      's.nome,s.id',
    );
  }
  private async servico(id: string, a: Actor, m: Db = this.db, lock = false) {
    const [row] = await m.query<
      {
        id: string;
        codigo: string;
        nome: string;
        tipo: string;
        valor: string;
        ativo: boolean;
        cobrarNaMatricula: boolean;
      }[]
    >(
      `SELECT id,codigo,nome,tipo,valor,ativo,cobrar_na_matricula AS "cobrarNaMatricula" FROM servico_cobravel WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL${lock ? ' FOR UPDATE' : ''}`,
      [id, a.escolaId],
    );
    if (!row) throw new NotFoundException('Serviço não encontrado');
    return row;
  }
  async detalheServico(id: string, a: Actor) {
    return this.servico(id, a);
  }
  private manageServico(c?: Concessao) {
    if (c?.escopo !== 'ESCOLA')
      throw new NotFoundException('Serviço não encontrado');
  }
  async criarServico(dto: CriarServicoDto, a: Actor, c?: Concessao) {
    this.manageServico(c);
    positive(dto.valor);
    return this.db.transaction(async (m) => {
      const codigo = dto.codigo.trim().toUpperCase();
      const exists = await m.query<{ id: string }[]>(
        `SELECT id FROM servico_cobravel WHERE escola_id=$1 AND upper(codigo)=$2 AND eliminado_em IS NULL`,
        [a.escolaId, codigo],
      );
      if (exists.length)
        throw new ConflictException('Código de serviço já existe');
      const [row] = await m.query<{ id: string }[]>(
        `INSERT INTO servico_cobravel (escola_id,codigo,nome,tipo,valor,ativo,cobrar_na_matricula) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [
          a.escolaId,
          codigo,
          dto.nome.trim(),
          dto.tipo,
          money(cents(dto.valor)),
          dto.ativo ?? true,
          dto.cobrarNaMatricula ?? false,
        ],
      );
      await this.audit(m, a, 'CRIAR', 'servico_cobravel', row.id);
      return this.servico(row.id, a, m);
    });
  }
  async editarServico(
    id: string,
    dto: EditarServicoDto,
    a: Actor,
    c?: Concessao,
  ) {
    this.manageServico(c);
    if (dto.valor !== undefined) positive(dto.valor);
    return this.db.transaction(async (m) => {
      await this.servico(id, a, m, true);
      const values: unknown[] = [];
      const fields: string[] = [];
      for (const [key, col] of Object.entries({
        codigo: 'codigo',
        nome: 'nome',
        tipo: 'tipo',
        valor: 'valor',
        ativo: 'ativo',
        cobrarNaMatricula: 'cobrar_na_matricula',
      })) {
        const value = dto[key as keyof EditarServicoDto];
        if (value === undefined) continue;
        const normalized =
          key === 'codigo'
            ? (value as string).trim().toUpperCase()
            : key === 'valor'
              ? money(cents(value as string))
              : key === 'nome'
                ? (value as string).trim()
                : value;
        values.push(normalized);
        fields.push(`${col}=$${values.length}`);
      }
      if (fields.length) {
        if (dto.codigo) {
          const exists = await m.query<{ id: string }[]>(
            `SELECT id FROM servico_cobravel WHERE escola_id=$1 AND upper(codigo)=$2 AND id<>$3 AND eliminado_em IS NULL`,
            [a.escolaId, dto.codigo.trim().toUpperCase(), id],
          );
          if (exists.length)
            throw new ConflictException('Código de serviço já existe');
        }
        await m.query(
          `UPDATE servico_cobravel SET ${fields.join(',')} WHERE id=$${values.length + 1} AND escola_id=$${values.length + 2}`,
          [...values, id, a.escolaId],
        );
      }
      await this.audit(m, a, 'EDITAR', 'servico_cobravel', id);
      return this.servico(id, a, m);
    });
  }
  async prepararCobranca(matriculaId: string, a: Actor, c?: Concessao) {
    const [row] = await this.db.query<
      {
        matriculaId: string;
        codigo: string;
        estudanteId: string;
        estudanteNome: string;
        filialId: string;
        pacoteNome: string | null;
        prestacoes: number | null;
        valorLiquido: string;
      }[]
    >(
      `SELECT m.id AS "matriculaId",m.codigo,m.estudante_id AS "estudanteId",e.nome_completo AS "estudanteNome",m.filial_id AS "filialId",p.nome AS "pacoteNome",p.prestacoes_max AS prestacoes,(m.preco_acordado-m.desconto)::numeric(14,2) AS "valorLiquido" FROM matricula m JOIN estudante e ON e.id=m.estudante_id AND e.escola_id=m.escola_id LEFT JOIN pacote p ON p.id=m.pacote_id AND p.escola_id=m.escola_id WHERE m.id=$1 AND m.escola_id=$2 AND m.eliminado_em IS NULL`,
      [matriculaId, a.escolaId],
    );
    if (!row) throw new NotFoundException('Matrícula não encontrada');
    await this.canWrite(this.db, a, c, row.filialId, row.estudanteId);
    const prestacoes = await this.db.query<
      {
        id: string;
        numeroPrestacao: number;
        totalPrestacoes: number;
        valor: string;
        saldo: string;
        dataVencimento: string;
        situacao: string;
      }[]
    >(
      `SELECT id,numero_prestacao AS "numeroPrestacao",total_prestacoes AS "totalPrestacoes",valor,saldo,data_vencimento AS "dataVencimento",situacao FROM vw_cobranca WHERE escola_id=$1 AND matricula_id=$2 AND tipo='PACOTE' ORDER BY numero_prestacao`,
      [a.escolaId, matriculaId],
    );
    return { ...row, prestacoesPacote: prestacoes };
  }
  private async cobranca(
    id: string,
    a: Actor,
    c?: Concessao,
    m: Db = this.db,
    lock = false,
  ): Promise<Cobranca> {
    const p: unknown[] = [id, a.escolaId];
    const scope = this.scope(p, a, c, 'c', 'c.estudante_id');
    if (lock) {
      const locked = await m.query<{ id: string }[]>(
        `SELECT id FROM cobranca WHERE id=$1 AND escola_id=$2 FOR UPDATE`,
        [id, a.escolaId],
      );
      if (!locked.length)
        throw new NotFoundException('Cobrança não encontrada');
    }
    const rows = await m.query<Cobranca[]>(
      `SELECT ${camposC} FROM vw_cobranca c WHERE c.id=$1 AND c.escola_id=$2${scope}`,
      p,
    );
    if (!rows.length) throw new NotFoundException('Cobrança não encontrada');
    return rows[0];
  }
  async listarCobrancas(q: CobrancasQueryDto, a: Actor, c?: Concessao) {
    const p: unknown[] = [a.escolaId];
    let w = `c.escola_id=$1${this.scope(p, a, c, 'c', 'c.estudante_id')}`;
    for (const [key, col] of Object.entries({
      estudanteId: 'estudante_id',
      matriculaId: 'matricula_id',
      filialId: 'filial_id',
      tipo: 'tipo',
      situacao: 'situacao',
      vencimentoDe: 'data_vencimento',
      vencimentoAte: 'data_vencimento',
    })) {
      const value = q[key as keyof CobrancasQueryDto];
      if (value === undefined) continue;
      p.push(value);
      w += ` AND c.${col}${key === 'vencimentoDe' ? '>=' : key === 'vencimentoAte' ? '<=' : '='}$${p.length}`;
    }
    return this.list<Cobranca>(
      'vw_cobranca c',
      camposC,
      w,
      p,
      q,
      'c.data_vencimento ASC,c.id ASC',
    );
  }
  async detalheCobranca(id: string, a: Actor, c?: Concessao) {
    const item = await this.cobranca(id, a, c);
    const alocacoes = await this.db.query<
      {
        pagamentoId: string;
        numero: string;
        estado: string;
        valor: string;
        dataPagamento: Date;
      }[]
    >(
      `SELECT p.id AS "pagamentoId",p.numero,p.estado,a.valor,p.data_pagamento AS "dataPagamento" FROM pagamento_alocacao a JOIN pagamento p ON p.id=a.pagamento_id AND p.escola_id=a.escola_id WHERE a.cobranca_id=$1 AND a.escola_id=$2 ORDER BY p.data_pagamento DESC`,
      [id, a.escolaId],
    );
    return { ...item, alocacoes };
  }
  async criarCobranca(dto: CriarCobrancaDto, a: Actor, c?: Concessao) {
    validDate(dto.dataVencimento);
    return this.db.transaction(async (m) => {
      const [matricula] = await m.query<
        { filialId: string; estudanteId: string; codigo: string }[]
      >(
        `SELECT filial_id AS "filialId",estudante_id AS "estudanteId",codigo FROM matricula WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL AND estado NOT IN ('CANCELADA','DESISTENTE','TRANSFERIDA')`,
        [dto.matriculaId, a.escolaId],
      );
      if (!matricula) throw new NotFoundException('Matrícula não encontrada');
      await this.canWrite(m, a, c, matricula.filialId, matricula.estudanteId);
      const [servico] = await m.query<
        { id: string; nome: string; tipo: string; valor: string }[]
      >(
        `SELECT id,nome,tipo,valor FROM servico_cobravel WHERE id=$1 AND escola_id=$2 AND ativo=true AND eliminado_em IS NULL`,
        [dto.servicoId, a.escolaId],
      );
      if (!servico) throw new NotFoundException('Serviço não encontrado');
      const [row] = await m.query<{ id: string }[]>(
        `INSERT INTO cobranca (escola_id,filial_id,estudante_id,matricula_id,servico_id,tipo,descricao,valor,data_vencimento,criado_por) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [
          a.escolaId,
          matricula.filialId,
          matricula.estudanteId,
          dto.matriculaId,
          servico.id,
          servico.tipo,
          servico.nome,
          servico.valor,
          dto.dataVencimento,
          a.id,
        ],
      );
      await this.audit(m, a, 'CRIAR', 'cobranca', row.id);
      return this.cobranca(row.id, a, c, m);
    });
  }
  async anularCobranca(id: string, dto: AnularDto, a: Actor, c?: Concessao) {
    return this.db.transaction(async (m) => {
      const item = await this.cobranca(id, a, c, m, true);
      await this.canWrite(m, a, c, item.filialId, item.estudanteId);
      if (item.estado === 'ANULADA')
        throw new ConflictException('Cobrança já anulada');
      if (cents(item.valorPago) > 0)
        throw new ConflictException('COBRANCA_COM_PAGAMENTOS');
      await m.query(
        `UPDATE cobranca SET estado='ANULADA',anulada_em=now(),anulada_por=$3,motivo_anulacao=$4 WHERE id=$1 AND escola_id=$2`,
        [id, a.escolaId, a.id, dto.motivo],
      );
      await this.audit(m, a, 'ANULAR', 'cobranca', id);
      return this.cobranca(id, a, c, m);
    });
  }
  private async pagamento(
    id: string,
    a: Actor,
    c?: Concessao,
    m: Db = this.db,
    lock = false,
  ): Promise<Pagamento> {
    const p: unknown[] = [id, a.escolaId];
    const scope = this.scope(p, a, c, 'p', 'p.estudante_id');
    const rows = await m.query<Pagamento[]>(
      `SELECT ${camposP} FROM pagamento p WHERE p.id=$1 AND p.escola_id=$2${scope}${lock ? ' FOR UPDATE OF p' : ''}`,
      p,
    );
    if (!rows.length) throw new NotFoundException('Pagamento não encontrado');
    return rows[0];
  }
  async listarPagamentos(q: PagamentosQueryDto, a: Actor, c?: Concessao) {
    const p: unknown[] = [a.escolaId];
    let w = `p.escola_id=$1${this.scope(p, a, c, 'p', 'p.estudante_id')}`;
    for (const [key, col] of Object.entries({
      estudanteId: 'estudante_id',
      filialId: 'filial_id',
      metodo: 'metodo',
      estado: 'estado',
      de: 'data_pagamento',
      ate: 'data_pagamento',
    })) {
      const value = q[key as keyof PagamentosQueryDto];
      if (value === undefined) continue;
      p.push(value);
      w += ` AND p.${col}${key === 'de' ? '>=' : key === 'ate' ? '<' : '='}$${p.length}${key === 'ate' ? "::date + interval '1 day'" : ''}`;
    }
    return this.list<Pagamento>(
      'pagamento p',
      camposP,
      w,
      p,
      q,
      'p.data_pagamento DESC,p.id DESC',
    );
  }
  async detalhePagamento(id: string, a: Actor, c?: Concessao) {
    const item = await this.pagamento(id, a, c);
    const alocacoes = await this.db.query<
      {
        cobrancaId: string;
        valor: string;
        descricao: string;
        dataVencimento: string;
      }[]
    >(
      `SELECT a.cobranca_id AS "cobrancaId",a.valor,c.descricao,c.data_vencimento AS "dataVencimento" FROM pagamento_alocacao a JOIN cobranca c ON c.id=a.cobranca_id AND c.escola_id=a.escola_id WHERE a.pagamento_id=$1 AND a.escola_id=$2 ORDER BY c.data_vencimento,c.id`,
      [id, a.escolaId],
    );
    return { ...item, alocacoes };
  }
  async carregarComprovativo(
    id: string,
    ficheiro: Express.Multer.File | undefined,
    a: Actor,
    c?: Concessao,
  ) {
    if (!ficheiro || ficheiro.size > 5 * 1024 * 1024)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'Comprovativo em falta ou maior que 5 MB',
      });
    const formato = detectarAnexo(ficheiro.buffer);
    if (!formato)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'Formato não suportado (PDF, JPEG, PNG ou WEBP)',
      });
    const item = await this.pagamento(id, a, c);
    await this.canWrite(this.db, a, c, item.filialId, item.estudanteId);
    if (item.estado !== 'CONFIRMADO')
      throw new ConflictException('Pagamento não confirmado');
    const key = `escolas/${a.escolaId}/pagamentos/${randomUUID()}.${formato.extensao}`;
    await this.storage.put(key, ficheiro.buffer, {
      contentType: formato.mimeType,
    });
    let antiga: string | null = null;
    try {
      await this.db.transaction(async (m) => {
        const atual = await this.pagamento(id, a, c, m, true);
        await this.canWrite(m, a, c, atual.filialId, atual.estudanteId);
        if (atual.estado !== 'CONFIRMADO')
          throw new ConflictException('Pagamento não confirmado');
        const [row] = await m.query<{ comprovativoKey: string | null }[]>(
          `SELECT comprovativo_key AS "comprovativoKey" FROM pagamento WHERE id=$1 AND escola_id=$2`,
          [id, a.escolaId],
        );
        antiga = row.comprovativoKey;
        await m.query(
          `UPDATE pagamento SET comprovativo_key=$3 WHERE id=$1 AND escola_id=$2`,
          [id, a.escolaId, key],
        );
        await this.audit(m, a, 'CARREGAR_COMPROVATIVO', 'pagamento', id);
      });
    } catch (erro) {
      await this.storage.delete(key).catch(() => undefined);
      throw erro;
    }
    if (antiga) await this.storage.delete(antiga).catch(() => undefined);
    return this.detalhePagamento(id, a, c);
  }
  async ficheiroComprovativo(id: string, a: Actor, c?: Concessao) {
    return this.db.transaction(async (m) => {
      await this.pagamento(id, a, c, m, true);
      const rows = await m.query<{ key: string | null }[]>(
        `SELECT comprovativo_key AS key FROM pagamento WHERE id=$1 AND escola_id=$2`,
        [id, a.escolaId],
      );
      const key = rows[0]?.key;
      if (!key) throw new NotFoundException('Comprovativo não encontrado');
      const formato = key.split('.').pop();
      const contentType =
        formato === 'pdf'
          ? 'application/pdf'
          : formato === 'png'
            ? 'image/png'
            : formato === 'webp'
              ? 'image/webp'
              : 'image/jpeg';
      return {
        ficheiro: await this.storage.getBuffer(key),
        contentType,
        nome: `comprovativo-${id}.${formato}`,
      };
    });
  }
  async registarPagamento(
    dto: RegistarPagamentoDto,
    key: string | undefined,
    a: Actor,
    c?: Concessao,
  ) {
    positive(dto.valorTotal);
    if (dto.metodo !== 'NUMERARIO' && !dto.referenciaExterna?.trim())
      throw new UnprocessableEntityException('Referência externa obrigatória');
    if (key && (key.length > 80 || !key.trim()))
      throw new UnprocessableEntityException('Idempotency-Key inválida');
    if (dto.alocarAutomaticamente && dto.alocacoes?.length)
      throw new UnprocessableEntityException(
        'Escolha apenas uma forma de alocação',
      );
    return this.db.transaction(async (m) => {
      await this.canWrite(m, a, c, dto.filialId, dto.estudanteId);
      if (key) {
        await m.query(
          `SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))`,
          [a.escolaId, key],
        );
        const old = await m.query<Pagamento[]>(
          `SELECT ${camposP} FROM pagamento p WHERE p.escola_id=$1 AND p.idempotency_key=$2`,
          [a.escolaId, key],
        );
        if (old.length) {
          if (
            old[0].estudanteId !== dto.estudanteId ||
            old[0].filialId !== dto.filialId ||
            cents(old[0].valorTotal) !== cents(dto.valorTotal) ||
            old[0].metodo !== dto.metodo ||
            (old[0].referenciaExterna ?? null) !==
              (dto.referenciaExterna?.trim() || null)
          )
            throw new ConflictException(
              'Idempotency-Key já utilizada com outro pagamento',
            );
          return this.detalhePagamento(old[0].id, a, c);
        }
      }
      const student = await m.query<{ id: string }[]>(
        `SELECT id FROM estudante WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
        [dto.estudanteId, a.escolaId],
      );
      const filial = await m.query<{ id: string }[]>(
        `SELECT id FROM filial WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
        [dto.filialId, a.escolaId],
      );
      if (!student.length || !filial.length)
        throw new NotFoundException('Estudante ou filial não encontrado');
      let ids = dto.alocarAutomaticamente
        ? (
            await m.query<{ id: string }[]>(
              `SELECT id FROM cobranca WHERE escola_id=$1 AND estudante_id=$2 AND estado='ABERTA' ORDER BY data_vencimento,id`,
              [a.escolaId, dto.estudanteId],
            )
          ).map((x) => x.id)
        : (dto.alocacoes ?? []).map((x) => x.cobrancaId);
      ids = [...new Set(ids)].sort();
      if (
        !ids.length ||
        (!dto.alocarAutomaticamente && ids.length !== dto.alocacoes?.length)
      )
        throw new UnprocessableEntityException('Alocações inválidas');
      const locked = await m.query<
        { id: string; estudanteId: string; estado: string; valor: string }[]
      >(
        `SELECT id,estudante_id AS "estudanteId",estado,valor FROM cobranca WHERE escola_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR UPDATE`,
        [a.escolaId, ids],
      );
      if (
        locked.length !== ids.length ||
        locked.some(
          (x) => x.estudanteId !== dto.estudanteId || x.estado !== 'ABERTA',
        )
      )
        throw new UnprocessableEntityException(
          'Cobrança inválida para este pagamento',
        );
      const balances = await m.query<
        { id: string; saldo: string; dataVencimento: string }[]
      >(
        `SELECT id,saldo,data_vencimento AS "dataVencimento" FROM vw_cobranca WHERE escola_id=$1 AND id=ANY($2::uuid[])`,
        [a.escolaId, ids],
      );
      const byId = new Map(balances.map((x) => [x.id, x]));
      let remaining = cents(dto.valorTotal);
      const allocations: { id: string; amount: number }[] = [];
      const ordered = dto.alocarAutomaticamente
        ? [...balances].sort(
            (x, y) =>
              x.dataVencimento.localeCompare(y.dataVencimento) ||
              x.id.localeCompare(y.id),
          )
        : (dto.alocacoes ?? []);
      for (const x of ordered) {
        const id = 'cobrancaId' in x ? x.cobrancaId : x.id;
        const saldo = cents(byId.get(id)!.saldo);
        const amount =
          'cobrancaId' in x ? cents(x.valor) : Math.min(remaining, saldo);
        if ('cobrancaId' in x) positive(x.valor);
        if (amount > saldo)
          throw new UnprocessableEntityException('ALOCACAO_EXCEDE_SALDO');
        if (amount > 0) {
          allocations.push({ id, amount });
          remaining -= amount;
        }
      }
      if (remaining !== 0)
        throw new UnprocessableEntityException('VALOR_NAO_ALOCADO');
      const [periodo] = await m.query<{ ano: number }[]>(
        `SELECT EXTRACT(YEAR FROM now() AT TIME ZONE COALESCE((SELECT fuso_horario FROM escola_identidade WHERE escola_id=$1),'Africa/Luanda'))::int AS ano`,
        [a.escolaId],
      );
      const year = periodo.ano;
      const [seq] = await m.query<{ numero: number }[]>(
        `SELECT fn_proximo_numero($1,'RECIBO',$2) AS numero`,
        [a.escolaId, year],
      );
      const numero = `REC-${year}-${String(seq.numero).padStart(6, '0')}`;
      const [row] = await m.query<{ id: string }[]>(
        `INSERT INTO pagamento (escola_id,filial_id,estudante_id,numero,valor_total,metodo,referencia_externa,recebido_por,idempotency_key,observacoes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [
          a.escolaId,
          dto.filialId,
          dto.estudanteId,
          numero,
          money(cents(dto.valorTotal)),
          dto.metodo,
          dto.referenciaExterna?.trim() || null,
          a.id,
          key ?? null,
          dto.observacoes ?? null,
        ],
      );
      for (const item of allocations)
        await m.query(
          `INSERT INTO pagamento_alocacao (escola_id,pagamento_id,cobranca_id,valor) VALUES ($1,$2,$3,$4)`,
          [a.escolaId, row.id, item.id, money(item.amount)],
        );
      await this.audit(m, a, 'CRIAR', 'pagamento', row.id);
      const alocacoes = await m.query<{ cobrancaId: string; valor: string }[]>(
        `SELECT cobranca_id AS "cobrancaId",valor FROM pagamento_alocacao WHERE pagamento_id=$1`,
        [row.id],
      );
      return { ...(await this.pagamento(row.id, a, c, m)), alocacoes };
    });
  }
  async anularPagamento(id: string, dto: AnularDto, a: Actor, c?: Concessao) {
    return this.db.transaction(async (m) => {
      const item = await this.pagamento(id, a, c, m, true);
      await this.canWrite(m, a, c, item.filialId, item.estudanteId);
      if (item.estado === 'ANULADO')
        throw new ConflictException('PAGAMENTO_JA_ANULADO');
      await m.query(
        `UPDATE pagamento SET estado='ANULADO',anulado_em=now(),anulado_por=$3,motivo_anulacao=$4 WHERE id=$1 AND escola_id=$2`,
        [id, a.escolaId, a.id, dto.motivo],
      );
      await m.query(
        `UPDATE documento_emitido SET anulado_em=now(),anulado_por=$3,motivo_anulacao=$4 WHERE pagamento_id=$1 AND escola_id=$2 AND tipo='RECIBO' AND anulado_em IS NULL`,
        [id, a.escolaId, a.id, dto.motivo],
      );
      await this.audit(m, a, 'ANULAR', 'pagamento', id);
      return this.pagamento(id, a, c, m);
    });
  }
  async listarDespesas(q: DespesasQueryDto, a: Actor, c?: Concessao) {
    const p: unknown[] = [a.escolaId];
    let w = `d.escola_id=$1 AND d.eliminado_em IS NULL${this.scope(p, a, c, 'd')}`;
    for (const [key, col] of Object.entries({
      filialId: 'filial_id',
      veiculoId: 'veiculo_id',
      categoria: 'categoria',
      de: 'data_despesa',
      ate: 'data_despesa',
    })) {
      const value = q[key as keyof DespesasQueryDto];
      if (value === undefined) continue;
      p.push(value);
      w += ` AND d.${col}${key === 'de' ? '>=' : key === 'ate' ? '<=' : '='}$${p.length}`;
    }
    return this.list(
      'despesa d',
      camposD,
      w,
      p,
      q,
      'd.data_despesa DESC,d.id DESC',
    );
  }
  private async despesa(
    id: string,
    a: Actor,
    c?: Concessao,
    m: Db = this.db,
    lock = false,
  ) {
    const p: unknown[] = [id, a.escolaId];
    const rows = await m.query<Array<{ id: string; filialId: string }>>(
      `SELECT ${camposD} FROM despesa d WHERE d.id=$1 AND d.escola_id=$2 AND d.eliminado_em IS NULL${this.scope(p, a, c, 'd')}${lock ? ' FOR UPDATE OF d' : ''}`,
      p,
    );
    if (!rows.length) throw new NotFoundException('Despesa não encontrada');
    return rows[0];
  }
  async criarDespesa(dto: CriarDespesaDto, a: Actor, c?: Concessao) {
    positive(dto.valor);
    validDate(dto.dataDespesa);
    return this.db.transaction(async (m) => {
      await this.canWrite(m, a, c, dto.filialId);
      const filial = await m.query<{ id: string }[]>(
        `SELECT id FROM filial WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
        [dto.filialId, a.escolaId],
      );
      if (!filial.length) throw new NotFoundException('Filial não encontrada');
      if (dto.veiculoId) {
        const v = await m.query<{ id: string }[]>(
          `SELECT id FROM veiculo WHERE id=$1 AND escola_id=$2 AND filial_id=$3 AND eliminado_em IS NULL`,
          [dto.veiculoId, a.escolaId, dto.filialId],
        );
        if (!v.length) throw new NotFoundException('Veículo não encontrado');
      }
      const [row] = await m.query<{ id: string }[]>(
        `INSERT INTO despesa (escola_id,filial_id,veiculo_id,categoria,descricao,valor,data_despesa,fornecedor,criado_por) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [
          a.escolaId,
          dto.filialId,
          dto.veiculoId ?? null,
          dto.categoria,
          dto.descricao,
          money(cents(dto.valor)),
          dto.dataDespesa,
          dto.fornecedor ?? null,
          a.id,
        ],
      );
      await this.audit(m, a, 'CRIAR', 'despesa', row.id);
      return this.despesa(row.id, a, c, m);
    });
  }
  async editarDespesa(
    id: string,
    dto: EditarDespesaDto,
    a: Actor,
    c?: Concessao,
  ) {
    if (dto.valor !== undefined) positive(dto.valor);
    if (dto.dataDespesa) validDate(dto.dataDespesa);
    return this.db.transaction(async (m) => {
      const old = await this.despesa(id, a, c, m, true);
      await this.canWrite(m, a, c, old.filialId);
      const filialId = dto.filialId ?? old.filialId;
      await this.canWrite(m, a, c, filialId);
      if (dto.filialId) {
        const f = await m.query<{ id: string }[]>(
          `SELECT id FROM filial WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
          [filialId, a.escolaId],
        );
        if (!f.length) throw new NotFoundException('Filial não encontrada');
      }
      if (dto.veiculoId) {
        const v = await m.query<{ id: string }[]>(
          `SELECT id FROM veiculo WHERE id=$1 AND escola_id=$2 AND filial_id=$3 AND eliminado_em IS NULL`,
          [dto.veiculoId, a.escolaId, filialId],
        );
        if (!v.length) throw new NotFoundException('Veículo não encontrado');
      }
      const values: unknown[] = [];
      const sets: string[] = [];
      for (const [key, col] of Object.entries({
        filialId: 'filial_id',
        veiculoId: 'veiculo_id',
        categoria: 'categoria',
        descricao: 'descricao',
        valor: 'valor',
        dataDespesa: 'data_despesa',
        fornecedor: 'fornecedor',
      })) {
        const v = dto[key as keyof EditarDespesaDto];
        if (v !== undefined) {
          values.push(key === 'valor' ? money(cents(v)) : v);
          sets.push(`${col}=$${values.length}`);
        }
      }
      if (sets.length)
        await m.query(
          `UPDATE despesa SET ${sets.join(',')} WHERE id=$${values.length + 1} AND escola_id=$${values.length + 2}`,
          [...values, id, a.escolaId],
        );
      await this.audit(m, a, 'EDITAR', 'despesa', id);
      return this.despesa(id, a, c, m);
    });
  }
  async eliminarDespesa(id: string, a: Actor, c?: Concessao) {
    return this.db.transaction(async (m) => {
      const old = await this.despesa(id, a, c, m, true);
      await this.canWrite(m, a, c, old.filialId);
      await m.query(
        `UPDATE despesa SET eliminado_em=now() WHERE id=$1 AND escola_id=$2`,
        [id, a.escolaId],
      );
      await this.audit(m, a, 'ELIMINAR', 'despesa', id);
      return { id };
    });
  }
  async resumo(q: ResumoQueryDto, a: Actor, c?: Concessao) {
    if (q.de) validDate(q.de);
    if (q.ate) validDate(q.ate);
    if (q.de && q.ate && q.de > q.ate)
      throw new UnprocessableEntityException('Período inválido');
    const p: unknown[] = [a.escolaId];
    let scope = this.scope(p, a, c, 'x');
    if (q.filialId) {
      p.push(q.filialId);
      scope += ` AND x.filial_id=$${p.length}`;
    }
    const dates = (column: string) =>
      `${q.de ? ` AND ${column}>=$${p.length + 1}` : ''}${q.ate ? ` AND ${column}<$${p.length + (q.de ? 2 : 1)}::date + interval '1 day'` : ''}`;
    const dp = [...p, ...(q.de ? [q.de] : []), ...(q.ate ? [q.ate] : [])];
    const [payments] = await this.db.query<Array<{ total: string }>>(
      `SELECT COALESCE(sum(x.valor_total),0)::numeric(14,2) AS total FROM pagamento x WHERE x.escola_id=$1 AND x.estado='CONFIRMADO'${scope}${dates('x.data_pagamento')}`,
      dp,
    );
    const [expenses] = await this.db.query<Array<{ total: string }>>(
      `SELECT COALESCE(sum(x.valor),0)::numeric(14,2) AS total FROM despesa x WHERE x.escola_id=$1 AND x.eliminado_em IS NULL${scope}${dates('x.data_despesa')}`,
      dp,
    );
    const [charges] = await this.db.query<
      Array<{ aberto: string; atraso: string }>
    >(
      `SELECT COALESCE(sum(x.saldo) FILTER (WHERE x.estado='ABERTA'),0)::numeric(14,2) AS aberto,COALESCE(sum(x.saldo) FILTER (WHERE x.situacao='EM_ATRASO'),0)::numeric(14,2) AS atraso FROM vw_cobranca x WHERE x.escola_id=$1${scope}${dates('x.data_vencimento')}`,
      dp,
    );
    const receipts = await this.db.query<
      Array<{ mes: string; receitas: string }>
    >(
      `SELECT to_char(date_trunc('month',x.data_pagamento),'YYYY-MM') AS mes,sum(x.valor_total)::numeric(14,2) AS receitas FROM pagamento x WHERE x.escola_id=$1 AND x.estado='CONFIRMADO'${scope}${dates('x.data_pagamento')} GROUP BY 1 ORDER BY 1`,
      dp,
    );
    const costs = await this.db.query<Array<{ mes: string; despesas: string }>>(
      `SELECT to_char(date_trunc('month',x.data_despesa),'YYYY-MM') AS mes,sum(x.valor)::numeric(14,2) AS despesas FROM despesa x WHERE x.escola_id=$1 AND x.eliminado_em IS NULL${scope}${dates('x.data_despesa')} GROUP BY 1 ORDER BY 1`,
      dp,
    );
    const serie = new Map<
      string,
      { mes: string; receitas: string; despesas: string }
    >();
    for (const x of receipts)
      serie.set(x.mes, { mes: x.mes, receitas: x.receitas, despesas: '0.00' });
    for (const x of costs)
      serie.set(x.mes, {
        mes: x.mes,
        receitas: serie.get(x.mes)?.receitas ?? '0.00',
        despesas: x.despesas,
      });
    return {
      receitas: payments.total,
      emAberto: charges.aberto,
      emAtraso: charges.atraso,
      despesas: expenses.total,
      saldo: money(cents(payments.total) - cents(expenses.total)),
      serieMensal: [...serie.values()].sort((x, y) =>
        x.mes.localeCompare(y.mes),
      ),
    };
  }
  async relatorioAnual(q: RelatorioAnualQueryDto, a: Actor, c?: Concessao) {
    if (c?.escopo === 'PROPRIO')
      throw new NotFoundException('Relatório indisponível');
    const de = `${q.ano}-01-01`,
      ate = `${q.ano}-12-31`;
    const resumo = await this.resumo({ de, ate, filialId: q.filialId }, a, c);
    const p: unknown[] = [a.escolaId, de, `${q.ano + 1}-01-01`];
    let scope = this.scope(p, a, c, 'x');
    if (q.filialId) {
      p.push(q.filialId);
      scope += ` AND x.filial_id=$${p.length}`;
    }
    const metodos = await this.db.query<
      { metodo: string; total: string; quantidade: number }[]
    >(
      `SELECT x.metodo,COALESCE(sum(x.valor_total),0)::numeric(14,2) AS total,count(*)::int AS quantidade FROM pagamento x WHERE x.escola_id=$1 AND x.estado='CONFIRMADO' AND x.data_pagamento >= $2::date AND x.data_pagamento < $3::date${scope} GROUP BY x.metodo ORDER BY total DESC`,
      p,
    );
    const despesasPorCategoria = await this.db.query<
      { categoria: string; total: string; quantidade: number }[]
    >(
      `SELECT x.categoria,COALESCE(sum(x.valor),0)::numeric(14,2) AS total,count(*)::int AS quantidade FROM despesa x WHERE x.escola_id=$1 AND x.eliminado_em IS NULL AND x.data_despesa >= $2::date AND x.data_despesa < $3::date${scope} GROUP BY x.categoria ORDER BY total DESC`,
      p,
    );
    const cobrancasPorTipo = await this.db.query<
      { tipo: string; total: string; saldo: string; quantidade: number }[]
    >(
      `SELECT x.tipo,COALESCE(sum(x.valor),0)::numeric(14,2) AS total,COALESCE(sum(x.saldo),0)::numeric(14,2) AS saldo,count(*)::int AS quantidade FROM vw_cobranca x WHERE x.escola_id=$1 AND x.estado='ABERTA' AND x.data_vencimento >= $2::date AND x.data_vencimento < $3::date${scope} GROUP BY x.tipo ORDER BY total DESC`,
      p,
    );
    const serie = new Map(resumo.serieMensal.map((x) => [x.mes, x]));
    let acumulado = 0;
    const meses = Array.from({ length: 12 }, (_, i) => {
      const mes = `${q.ano}-${String(i + 1).padStart(2, '0')}`;
      const atual = serie.get(mes) ?? { receitas: '0.00', despesas: '0.00' };
      const saldo = money(cents(atual.receitas) - cents(atual.despesas));
      acumulado += cents(saldo);
      return {
        mes,
        receitas: atual.receitas,
        despesas: atual.despesas,
        saldo,
        saldoAcumulado: money(acumulado),
      };
    });
    return {
      ano: q.ano,
      filialId: q.filialId ?? null,
      ...resumo,
      serieMensal: meses,
      metodosPagamento: metodos,
      despesasPorCategoria,
      cobrancasPorTipo,
    };
  }
}
