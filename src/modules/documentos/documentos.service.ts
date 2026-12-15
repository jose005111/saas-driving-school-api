import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import type { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import type { Concessao } from '../acesso/resolver-permissoes';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import { estudanteProprio } from '../../common/tenant/propriedade';
import { STORAGE_PORT } from '../../infra/storage/storage.port';
import type { StoragePort } from '../../infra/storage/storage.port';
import { PdfBuilder, normalizarLogo } from './pdf.builder';

export const TIPOS_DOCUMENTO = [
  'RECIBO',
  'DECLARACAO_MATRICULA',
  'DECLARACAO_FREQUENCIA',
  'CONTRATO_FORMACAO',
  'CERTIFICADO_CONCLUSAO',
  'EXTRATO_FINANCEIRO',
  'FICHA_ESTUDANTE',
] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];
export type PedidoDocumento = {
  tipo: TipoDocumento;
  estudanteId?: string;
  matriculaId?: string;
  pagamentoId?: string;
  de?: string;
  ate?: string;
};
type Actor = UtilizadorAutenticado;
type Base = {
  estudanteId: string;
  filialId: string;
  nome: string;
  docNumero: string;
  numeroEstudante: number;
};
type Identidade = {
  nome: string;
  nif: string | null;
  endereco: string | null;
  corPrimaria: string;
  cabecalho: string | null;
  rodape: string | null;
  logoKey: string | null;
};
type Documento = {
  id: string;
  tipo: string;
  numero: string | null;
  ficheiroKey: string;
  estudanteId: string | null;
  filialId: string | null;
  anuladoEm: Date | null;
};
const series: Record<TipoDocumento, { tipo: string; prefixo: string } | null> =
  {
    RECIBO: { tipo: 'RECIBO', prefixo: 'REC' },
    DECLARACAO_MATRICULA: { tipo: 'DECLARACAO', prefixo: 'DEC' },
    DECLARACAO_FREQUENCIA: { tipo: 'DECLARACAO', prefixo: 'DEC' },
    CONTRATO_FORMACAO: { tipo: 'CONTRATO', prefixo: 'CTR' },
    CERTIFICADO_CONCLUSAO: { tipo: 'CERTIFICADO', prefixo: 'CERT' },
    EXTRATO_FINANCEIRO: { tipo: 'EXTRATO', prefixo: 'EXT' },
    FICHA_ESTUDANTE: null,
  };

@Injectable()
export class DocumentosService {
  constructor(
    private readonly db: DataSource,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly pdf: PdfBuilder,
  ) {}

  private async identidade(
    escolaId: string,
  ): Promise<Identidade & { logo?: Buffer }> {
    const [row] = await this.db.query<Identidade[]>(
      `SELECT e.nome,e.nif,e.endereco,i.cor_primaria AS "corPrimaria",
              i.cabecalho_documentos AS cabecalho,i.rodape_documentos AS rodape,i.logo_key AS "logoKey"
       FROM escola e LEFT JOIN escola_identidade i ON i.escola_id=e.id
       WHERE e.id=$1 AND e.eliminado_em IS NULL`,
      [escolaId],
    );
    if (!row) throw new NotFoundException('Escola não encontrada');
    let logo: Buffer | undefined;
    if (row.logoKey)
      logo = await this.storage
        .getBuffer(row.logoKey)
        .then(normalizarLogo)
        .catch(() => undefined);
    return { ...row, logo };
  }

  private async base(
    pedido: PedidoDocumento,
    actor: Actor,
    m: EntityManager,
  ): Promise<{ base: Base; contexto: Record<string, unknown> }> {
    const tipo = pedido.tipo;
    if (
      tipo === 'RECIBO' &&
      (!pedido.pagamentoId || pedido.estudanteId || pedido.matriculaId)
    )
      throw new UnprocessableEntityException(
        'Indique apenas pagamentoId para recibo',
      );
    if (
      [
        'DECLARACAO_MATRICULA',
        'DECLARACAO_FREQUENCIA',
        'CONTRATO_FORMACAO',
        'CERTIFICADO_CONCLUSAO',
      ].includes(tipo) &&
      (!pedido.matriculaId || pedido.estudanteId || pedido.pagamentoId)
    )
      throw new UnprocessableEntityException(
        'Indique apenas matriculaId para este documento',
      );
    if (
      ['EXTRATO_FINANCEIRO', 'FICHA_ESTUDANTE'].includes(tipo) &&
      (!pedido.estudanteId || pedido.matriculaId || pedido.pagamentoId)
    )
      throw new UnprocessableEntityException(
        'Indique apenas estudanteId para este documento',
      );
    let estudanteId = pedido.estudanteId;
    const contexto: Record<string, unknown> = {};
    if (pedido.pagamentoId) {
      const [p] = await m.query<Record<string, unknown>[]>(
        `SELECT p.estudante_id AS "estudanteId",p.numero,p.valor_total AS valor,p.metodo,p.data_pagamento AS data,p.estado
         FROM pagamento p WHERE p.id=$1 AND p.escola_id=$2`,
        [pedido.pagamentoId, actor.escolaId],
      );
      if (!p) throw new NotFoundException('Pagamento não encontrado');
      if (p.estado !== 'CONFIRMADO')
        throw new ConflictException('Pagamento anulado');
      estudanteId = String(p.estudanteId);
      Object.assign(contexto, p);
    }
    if (pedido.matriculaId) {
      const [matricula] = await m.query<Record<string, unknown>[]>(
        `SELECT m.estudante_id AS "estudanteId",m.codigo,m.estado,m.data_matricula AS "dataMatricula",
                m.preco_acordado AS preco,m.desconto,c.nome AS categoria,p.nome AS pacote
         FROM matricula m JOIN categoria_carta c ON c.id=m.categoria_id
         LEFT JOIN pacote p ON p.id=m.pacote_id
         WHERE m.id=$1 AND m.escola_id=$2 AND m.eliminado_em IS NULL`,
        [pedido.matriculaId, actor.escolaId],
      );
      if (!matricula) throw new NotFoundException('Matrícula não encontrada');
      estudanteId = String(matricula.estudanteId);
      Object.assign(contexto, matricula);
      if (tipo === 'CERTIFICADO_CONCLUSAO' && matricula.estado !== 'CONCLUIDA')
        throw new ConflictException('Matrícula ainda não concluída');
      if (
        tipo === 'DECLARACAO_MATRICULA' &&
        !['ATIVA', 'PENDENTE', 'SUSPENSA'].includes(String(matricula.estado))
      )
        throw new ConflictException('Estado da matrícula inválido');
    }
    const [base] = await m.query<Base[]>(
      `SELECT e.id AS "estudanteId",e.filial_id AS "filialId",e.nome_completo AS nome,
              e.doc_numero AS "docNumero",e.numero AS "numeroEstudante"
       FROM estudante e WHERE e.id=$1 AND e.escola_id=$2 AND e.eliminado_em IS NULL`,
      [estudanteId, actor.escolaId],
    );
    if (!base) throw new NotFoundException('Estudante não encontrado');
    return { base, contexto };
  }

  private async verificarEscopo(
    m: EntityManager,
    actor: Actor,
    concessao: Concessao | undefined,
    base: Base,
  ) {
    if (!concessao) throw new NotFoundException();
    garantirEscopoEscrita(
      concessao,
      base.filialId,
      await estudanteProprio(m, base.estudanteId, actor.id),
    );
  }

  private async linhas(
    pedido: PedidoDocumento,
    base: Base,
    contexto: Record<string, unknown>,
    m: EntityManager,
    escolaId: string,
  ): Promise<string[]> {
    const introducao: Record<TipoDocumento, string> = {
      RECIBO:
        'Para os devidos efeitos, confirma-se o recebimento do pagamento abaixo identificado.',
      DECLARACAO_MATRICULA:
        'Declara-se que o estudante se encontra matriculado nesta escola de condução.',
      DECLARACAO_FREQUENCIA:
        'Declara-se que o estudante frequenta a formação indicada, com as aulas registadas até à data de emissão.',
      CONTRATO_FORMACAO:
        'A escola e o estudante acordam a prestação da formação de condução nas condições abaixo descritas.',
      CERTIFICADO_CONCLUSAO:
        'Certifica-se que o estudante concluiu a formação da matrícula indicada.',
      EXTRATO_FINANCEIRO:
        'Resumo das cobranças e dos saldos do estudante no período indicado.',
      FICHA_ESTUDANTE:
        'Ficha de identificação, matrículas e progresso do estudante.',
    };
    const linhas = [
      introducao[pedido.tipo],
      '',
      `Estudante: ${base.nome}`,
      `N.º de estudante: ${base.numeroEstudante}`,
      `Documento de identificação: ${base.docNumero}`,
    ];
    const info = (campo: string) => {
      const valor = contexto[campo];
      if (valor instanceof Date)
        return new Intl.DateTimeFormat('pt-AO', {
          dateStyle: 'short',
          timeStyle: 'short',
          timeZone: 'Africa/Luanda',
        }).format(valor);
      return typeof valor === 'string' || typeof valor === 'number'
        ? String(valor)
        : '';
    };
    if (pedido.matriculaId) {
      linhas.push(
        `Matrícula: ${info('codigo')}`,
        `Categoria: ${info('categoria')}`,
        `Estado: ${info('estado')}`,
        `Data de matrícula: ${info('dataMatricula')}`,
      );
      if (pedido.tipo === 'CONTRATO_FORMACAO') {
        linhas.push(
          `Pacote: ${contexto.pacote ? info('pacote') : 'Sem pacote'}`,
          `Preço acordado: ${info('preco')} AOA`,
          `Desconto: ${info('desconto')} AOA`,
        );
        const cobrancas = await m.query<
          Array<{ descricao: string; valor: string; vencimento: string }>
        >(
          `SELECT descricao,valor::text,data_vencimento::text AS vencimento FROM cobranca WHERE escola_id=$1 AND matricula_id=$2 AND tipo='PACOTE' ORDER BY numero_prestacao`,
          [escolaId, pedido.matriculaId],
        );
        linhas.push(
          ...cobrancas.map(
            (c) => `${c.descricao}: ${c.valor} AOA, vencimento ${c.vencimento}`,
          ),
        );
      }
      if (pedido.tipo === 'DECLARACAO_FREQUENCIA') {
        const [progresso] = await m.query<
          Array<{ teoricas: number; praticas: number }>
        >(
          `SELECT aulas_teoricas_frequentadas AS teoricas,aulas_praticas_realizadas AS praticas FROM vw_progresso_matricula WHERE matricula_id=$1 AND escola_id=$2`,
          [pedido.matriculaId, escolaId],
        );
        linhas.push(
          `Aulas teóricas frequentadas: ${progresso?.teoricas ?? 0}`,
          `Aulas práticas realizadas: ${progresso?.praticas ?? 0}`,
        );
      }
    }
    if (pedido.pagamentoId)
      linhas.push(
        `Pagamento: ${info('numero')}`,
        `Valor: ${info('valor')} AOA`,
        `Método: ${info('metodo')}`,
        `Data: ${info('data')}`,
      );
    if (pedido.tipo === 'EXTRATO_FINANCEIRO') {
      const cobrancas = await m.query<
        Array<{ descricao: string; valor: string; saldo: string }>
      >(
        `SELECT descricao,valor::text,saldo::text FROM vw_cobranca WHERE escola_id=$1 AND estudante_id=$2 AND ($3::date IS NULL OR data_vencimento >= $3::date) AND ($4::date IS NULL OR data_vencimento <= $4::date) ORDER BY data_vencimento,id`,
        [escolaId, base.estudanteId, pedido.de ?? null, pedido.ate ?? null],
      );
      linhas.push(
        ...cobrancas.map(
          (c) => `${c.descricao}: ${c.valor} AOA; saldo ${c.saldo} AOA`,
        ),
      );
      const pagamentos = await m.query<
        Array<{ numero: string; valor: string; data: string }>
      >(
        `SELECT numero,valor_total::text AS valor,(data_pagamento AT TIME ZONE 'Africa/Luanda')::date::text AS data
         FROM pagamento WHERE escola_id=$1 AND estudante_id=$2 AND estado='CONFIRMADO'
           AND ($3::date IS NULL OR (data_pagamento AT TIME ZONE 'Africa/Luanda')::date >= $3::date)
           AND ($4::date IS NULL OR (data_pagamento AT TIME ZONE 'Africa/Luanda')::date <= $4::date)
         ORDER BY data_pagamento,id`,
        [escolaId, base.estudanteId, pedido.de ?? null, pedido.ate ?? null],
      );
      linhas.push(
        '',
        'Pagamentos:',
        ...pagamentos.map((p) => `${p.numero} em ${p.data}: ${p.valor} AOA`),
      );
    }
    if (pedido.tipo === 'FICHA_ESTUDANTE') {
      const matriculas = await m.query<
        Array<{ codigo: string; estado: string }>
      >(
        `SELECT codigo,estado FROM matricula WHERE escola_id=$1 AND estudante_id=$2 AND eliminado_em IS NULL ORDER BY data_matricula DESC`,
        [escolaId, base.estudanteId],
      );
      linhas.push(
        ...matriculas.map((x) => `Matrícula ${x.codigo}: ${x.estado}`),
      );
      const progresso = await m.query<
        Array<{ codigo: string; teoricas: number; praticas: number }>
      >(
        `SELECT m.codigo,v.aulas_teoricas_frequentadas AS teoricas,v.aulas_praticas_realizadas AS praticas
         FROM vw_progresso_matricula v JOIN matricula m ON m.id=v.matricula_id
         WHERE v.escola_id=$1 AND v.estudante_id=$2 ORDER BY m.data_matricula DESC`,
        [escolaId, base.estudanteId],
      );
      linhas.push(
        ...progresso.map(
          (x) =>
            `${x.codigo}: ${x.teoricas} aulas teóricas, ${x.praticas} aulas práticas`,
        ),
      );
    }
    return linhas;
  }

  async gerar(pedido: PedidoDocumento, actor: Actor, concessao?: Concessao) {
    for (const valor of [pedido.de, pedido.ate]) {
      if (
        valor &&
        (Number.isNaN(Date.parse(`${valor}T00:00:00Z`)) ||
          new Date(`${valor}T00:00:00Z`).toISOString().slice(0, 10) !== valor)
      )
        throw new UnprocessableEntityException('Data inválida');
    }
    if (pedido.de && pedido.ate && pedido.de > pedido.ate)
      throw new UnprocessableEntityException('Período inválido');
    const identidade = await this.identidade(actor.escolaId!);
    const titulo = pedido.tipo.replaceAll('_', ' ');
    let keyCriada: string | null = null;
    try {
      return await this.db.transaction(async (m) => {
        if (pedido.tipo === 'RECIBO')
          await m.query(
            `SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))`,
            [actor.escolaId, pedido.pagamentoId],
          );
        const { base, contexto } = await this.base(pedido, actor, m);
        await this.verificarEscopo(m, actor, concessao, base);
        if (pedido.tipo === 'RECIBO') {
          const [antigo] = await m.query<Documento[]>(
            `SELECT id,tipo,numero,ficheiro_key AS "ficheiroKey",anulado_em AS "anuladoEm" FROM documento_emitido WHERE escola_id=$1 AND tipo='RECIBO' AND pagamento_id=$2 ORDER BY gerado_em DESC LIMIT 1`,
            [actor.escolaId, pedido.pagamentoId],
          );
          if (antigo?.anuladoEm)
            throw new ConflictException(
              'Recibo anulado; não pode ser reemitido',
            );
          if (antigo)
            return {
              id: antigo.id,
              numero: antigo.numero,
              ficheiro: await this.storage.getBuffer(antigo.ficheiroKey),
            };
        }
        const linhas = await this.linhas(
          pedido,
          base,
          contexto,
          m,
          actor.escolaId!,
        );
        const serie = series[pedido.tipo];
        let numero: string | null =
          pedido.tipo === 'RECIBO' ? String(contexto.numero) : null;
        if (serie && pedido.tipo !== 'RECIBO') {
          const ano = Number(
            new Intl.DateTimeFormat('en-US', {
              timeZone: 'Africa/Luanda',
              year: 'numeric',
            }).format(new Date()),
          );
          const [row] = await m.query<{ numero: number }[]>(
            `SELECT fn_proximo_numero($1,$2,$3) AS numero`,
            [actor.escolaId, serie.tipo, ano],
          );
          const [prefixo] = await m.query<{ prefixo: string | null }[]>(
            `SELECT prefixo FROM serie_documental WHERE escola_id=$1 AND tipo=$2 AND ano=$3`,
            [actor.escolaId, serie.tipo, ano],
          );
          numero = `${prefixo?.prefixo || serie.prefixo}-${ano}-${String(row.numero).padStart(6, '0')}`;
        }
        const [utilizador] = await m.query<{ nome: string }[]>(
          `SELECT nome FROM utilizador WHERE id=$1 AND escola_id=$2`,
          [actor.id, actor.escolaId],
        );
        const ficheiro = await this.pdf.gerar({
          escola: identidade,
          titulo,
          linhas: numero ? [`Número: ${numero}`, ...linhas] : linhas,
          emitente: utilizador?.nome ?? actor.id,
        });
        const key = `escolas/${actor.escolaId}/documentos/${randomUUID()}.pdf`;
        await this.storage.put(key, ficheiro, {
          contentType: 'application/pdf',
        });
        keyCriada = key;
        const hash = createHash('sha256').update(ficheiro).digest('hex');
        const [row] = await m.query<{ id: string }[]>(
          `INSERT INTO documento_emitido (escola_id,tipo,numero,estudante_id,matricula_id,pagamento_id,ficheiro_key,hash_sha256,gerado_por)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
          [
            actor.escolaId,
            pedido.tipo,
            numero,
            base.estudanteId,
            pedido.matriculaId ?? null,
            pedido.pagamentoId ?? null,
            key,
            hash,
            actor.id,
          ],
        );
        await m.query(
          `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id) VALUES ($1,$2,'GERAR','documento_emitido',$3)`,
          [actor.escolaId, actor.id, row.id],
        );
        return { id: row.id, numero, ficheiro };
      });
    } catch (erro) {
      if (keyCriada)
        await this.storage.delete(keyCriada).catch(() => undefined);
      throw erro;
    }
  }

  private async documento(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    m: DataSource | EntityManager = this.db,
    lock = false,
  ) {
    const [row] = await m.query<Documento[]>(
      `SELECT d.id,d.tipo,d.numero,d.ficheiro_key AS "ficheiroKey",d.estudante_id AS "estudanteId",
              e.filial_id AS "filialId",d.anulado_em AS "anuladoEm"
       FROM documento_emitido d LEFT JOIN estudante e ON e.id=d.estudante_id
       WHERE d.id=$1 AND d.escola_id=$2${lock ? ' FOR UPDATE OF d' : ''}`,
      [id, actor.escolaId],
    );
    if (!row || !row.estudanteId || !row.filialId || !concessao)
      throw new NotFoundException();
    garantirEscopoEscrita(
      concessao,
      row.filialId,
      await estudanteProprio(m, row.estudanteId, actor.id),
    );
    return row;
  }

  async ficheiro(id: string, actor: Actor, concessao?: Concessao) {
    const row = await this.documento(id, actor, concessao);
    return {
      numero: row.numero,
      ficheiro: await this.storage.getBuffer(row.ficheiroKey),
    };
  }

  async anular(
    id: string,
    motivo: string,
    actor: Actor,
    concessao?: Concessao,
  ) {
    if (!motivo?.trim())
      throw new UnprocessableEntityException('Indique o motivo');
    return this.db.transaction(async (m) => {
      const row = await this.documento(id, actor, concessao, m, true);
      if (row.anuladoEm) throw new ConflictException('Documento já anulado');
      await m.query(
        `UPDATE documento_emitido SET anulado_em=now(),anulado_por=$3,motivo_anulacao=$4 WHERE id=$1 AND escola_id=$2`,
        [id, actor.escolaId, actor.id, motivo.trim()],
      );
      await m.query(
        `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id) VALUES ($1,$2,'ANULAR','documento_emitido',$3)`,
        [actor.escolaId, actor.id, id],
      );
      return { id, estado: 'ANULADO' };
    });
  }
}
