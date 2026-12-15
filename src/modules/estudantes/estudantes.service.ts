import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { Concessao } from '../acesso/resolver-permissoes';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import {
  estudanteProprio,
  sqlEstudanteProprio,
} from '../../common/tenant/propriedade';
import { filtroFilial, metaPaginacao } from '../../common/db/consulta';
import { STORAGE_PORT } from '../../infra/storage/storage.port';
import type { StoragePort } from '../../infra/storage/storage.port';
import {
  IMAGEM_CONTENT_TYPE,
  IMAGEM_EXTENSAO,
  detectarImagem,
} from '../../common/utils/imagem';
import { MatriculasService } from '../matriculas/matriculas.service';
import {
  AtualizarEstudanteDto,
  CriarEstudanteDto,
  EstadoEstudanteDto,
  EstudantesQueryDto,
  PesquisaEstudantesQueryDto,
} from './dto/estudantes.dto';

type Actor = UtilizadorAutenticado;

interface EstudanteRow {
  id: string;
  filialId: string;
  nomeCompleto: string;
  fotoKey: string | null;
}

function normalizarDoc(valor: string): string {
  return valor.replace(/\s+/g, '').toUpperCase();
}

@Injectable()
export class EstudantesService {
  constructor(
    private readonly db: DataSource,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly matriculasService: MatriculasService,
  ) {}

  private async audit(
    m: EntityManager,
    actor: Actor,
    acao: string,
    id: string,
    dados: object,
  ): Promise<void> {
    await m.query(
      `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,dados_depois)
       VALUES ($1,$2,$3,'estudante',$4,$5)`,
      [actor.escolaId, actor.id, acao, id, JSON.stringify(dados)],
    );
  }

  private async fotoUrl(key: string | null): Promise<string | null> {
    return key ? this.storage.getSignedUrl(key, 3600) : null;
  }

  private async ownEstudante(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    m: DataSource | EntityManager = this.db,
  ): Promise<EstudanteRow> {
    const rows = await m.query<EstudanteRow[]>(
      `SELECT id,filial_id AS "filialId",nome_completo AS "nomeCompleto",
              foto_key AS "fotoKey"
       FROM estudante WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    const row = rows[0];
    if (concessao) {
      let proprio = false;
      if (concessao.escopo === 'PROPRIO')
        proprio = await estudanteProprio(m, id, actor.id);
      garantirEscopoEscrita(concessao, row.filialId, proprio);
    }
    return row;
  }

  async criar(
    dto: CriarEstudanteDto,
    actor: Actor,
    concessao?: Concessao,
    podeDesconto = false,
  ) {
    if (concessao) garantirEscopoEscrita(concessao, dto.filialId, false);
    const id = await this.db.transaction(async (m) => {
      const numeros = await m.query<{ numero: number }[]>(
        `SELECT fn_proximo_numero($1,'ESTUDANTE',0) AS numero`,
        [actor.escolaId],
      );
      const inseridos = await m.query<{ id: string }[]>(
        `INSERT INTO estudante (escola_id,filial_id,numero,nome_completo,
           data_nascimento,genero,estado_civil,nacionalidade,naturalidade,
           doc_tipo,doc_numero,doc_validade,nif,email,telefone,
           telefone_alternativo,endereco,provincia,municipio,bairro,nome_pai,
           nome_mae,contacto_emergencia_nome,contacto_emergencia_telefone,
           observacoes,criado_por)
         VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8,'Angolana'),$9,$10,$11,
           $12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
         RETURNING id`,
        [
          actor.escolaId,
          dto.filialId,
          numeros[0].numero,
          dto.nomeCompleto.trim(),
          dto.dataNascimento ?? null,
          dto.genero ?? null,
          dto.estadoCivil ?? null,
          dto.nacionalidade ?? null,
          dto.naturalidade ?? null,
          dto.docTipo,
          normalizarDoc(dto.docNumero),
          dto.docValidade ?? null,
          dto.nif ?? null,
          dto.email ?? null,
          dto.telefone ?? null,
          dto.telefoneAlternativo ?? null,
          dto.endereco ?? null,
          dto.provincia ?? null,
          dto.municipio ?? null,
          dto.bairro ?? null,
          dto.nomePai ?? null,
          dto.nomeMae ?? null,
          dto.contactoEmergenciaNome ?? null,
          dto.contactoEmergenciaTelefone ?? null,
          dto.observacoes ?? null,
          actor.id,
        ],
      );
      const novoId = inseridos[0].id;
      if (dto.matricula)
        await this.matriculasService.criarComManager(
          m,
          { ...dto.matricula, estudanteId: novoId },
          actor,
          undefined,
          podeDesconto,
        );
      await this.audit(m, actor, 'estudante.criado', novoId, dto);
      return novoId;
    });
    return this.detalhe(id, actor, concessao);
  }

  async listar(q: EstudantesQueryDto, actor: Actor, concessao?: Concessao) {
    const params: unknown[] = [actor.escolaId];
    let where = 'v.escola_id=$1';
    where += filtroFilial(params, concessao, 'v.filial_id');
    if (concessao?.escopo === 'PROPRIO') {
      params.push(actor.id);
      where += ` AND ${sqlEstudanteProprio('v', params.length)}`;
    }
    if (q.estado) {
      params.push(q.estado);
      where += ` AND v.estado=$${params.length}`;
    }
    if (q.filialId) {
      params.push(q.filialId);
      where += ` AND v.filial_id=$${params.length}`;
    }
    if (q.categoriaId) {
      params.push(q.categoriaId);
      where += ` AND v.categoria_id=$${params.length}`;
    }
    if (q.turmaId) {
      params.push(q.turmaId);
      where += ` AND v.turma_id=$${params.length}`;
    }
    if (q.turmaAno) {
      params.push(q.turmaAno);
      where += ` AND v.turma_ano=$${params.length}`;
    }
    if (q.emAtraso === 'true') where += ' AND v.valor_em_atraso > 0';
    if (q.emAtraso === 'false')
      where += ' AND COALESCE(v.valor_em_atraso,0) <= 0';
    if (q.search && q.search.trim().length >= 2) {
      const escaped = q.search.trim().replace(/[\\%_]/g, '\\$&');
      params.push(`%${escaped}%`);
      const i = params.length;
      params.push(escaped);
      const j = params.length;
      where += ` AND (f_unaccent(lower(v.nome_completo)) LIKE f_unaccent(lower($${i}))
        OR v.doc_numero ILIKE $${i} OR v.numero::text = $${j}
        OR EXISTS (SELECT 1 FROM matricula sm WHERE sm.estudante_id=v.id
          AND sm.codigo ILIKE $${j}||'%' AND sm.eliminado_em IS NULL))`;
    }
    const [linhas, total] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT v.id,v.numero,v.nome_completo AS "nomeCompleto",
                v.doc_tipo AS "docTipo",v.doc_numero AS "docNumero",
                v.telefone,v.email,v.estado,v.foto_key AS "fotoKey",
                v.matricula_id AS "matriculaId",
                v.matricula_codigo AS "matriculaCodigo",
                v.matricula_estado AS "matriculaEstado",
                v.categoria_id AS "categoriaId",
                v.categoria_codigo AS "categoriaCodigo",
                v.turma_id AS "turmaId",v.turma_codigo AS "turmaCodigo",
                v.turma_ano AS "turmaAno",
                v.valor_em_atraso AS "valorEmAtraso",v.criado_em AS "criadoEm"
         FROM vw_estudante_listagem v
         WHERE ${where}
         ORDER BY v.nome_completo
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM vw_estudante_listagem v WHERE ${where}`,
        params,
      ),
    ]);
    const data = await Promise.all(
      linhas.map(async ({ fotoKey, ...rest }) => ({
        ...rest,
        fotoUrl: await this.fotoUrl(fotoKey as string | null),
      })),
    );
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(total[0].total)),
    };
  }

  async pesquisa(
    q: PesquisaEstudantesQueryDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    const termo = q.q.trim();
    if (termo.length < 2) return [];
    const params: unknown[] = [actor.escolaId];
    let where = 'v.escola_id=$1';
    where += filtroFilial(params, concessao, 'v.filial_id');
    if (concessao?.escopo === 'PROPRIO') {
      params.push(actor.id);
      where += ` AND ${sqlEstudanteProprio('v', params.length)}`;
    }
    const escaped = termo.replace(/[\\%_]/g, '\\$&');
    params.push(escaped);
    const i = params.length;
    params.push(`%${escaped}%`);
    const j = params.length;
    params.push(q.limit);
    const k = params.length;
    where += ` AND (v.numero::text = $${i}
      OR upper(v.doc_numero) LIKE upper($${j})
      OR f_unaccent(lower(v.nome_completo)) LIKE f_unaccent(lower($${j}))
      OR EXISTS (SELECT 1 FROM matricula sm WHERE sm.estudante_id=v.id
        AND sm.codigo ILIKE $${i}||'%' AND sm.eliminado_em IS NULL))`;
    const linhas = await this.db.query<Record<string, unknown>[]>(
      `SELECT v.id,v.numero,v.nome_completo AS "nomeCompleto",
              v.doc_tipo AS "docTipo",v.doc_numero AS "docNumero",
              v.telefone,v.estado,v.foto_key AS "fotoKey",
              v.turma_codigo AS "turmaCodigo",
              v.categoria_codigo AS "categoriaCodigo"
       FROM vw_estudante_listagem v
       WHERE ${where}
       ORDER BY (v.numero::text = $${i}) DESC,
         (upper(v.doc_numero) = upper($${i})) DESC,
         (f_unaccent(lower(v.nome_completo)) LIKE f_unaccent(lower($${i}))||'%') DESC,
         similarity(f_unaccent(lower(v.nome_completo)),f_unaccent(lower($${i}))) DESC,
         v.nome_completo,v.id
       LIMIT $${k}`,
      params,
    );
    return Promise.all(
      linhas.map(async ({ fotoKey, ...rest }) => ({
        ...rest,
        fotoUrl: await this.fotoUrl(fotoKey as string | null),
      })),
    );
  }

  async detalhe(id: string, actor: Actor, concessao?: Concessao) {
    await this.ownEstudante(id, actor, concessao);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT e.id,e.numero,e.nome_completo AS "nomeCompleto",
              e.data_nascimento AS "dataNascimento",e.genero,
              e.estado_civil AS "estadoCivil",e.nacionalidade,e.naturalidade,
              e.doc_tipo AS "docTipo",e.doc_numero AS "docNumero",
              e.doc_validade AS "docValidade",e.nif,e.email,e.telefone,
              e.telefone_alternativo AS "telefoneAlternativo",
              e.endereco,e.provincia,e.municipio,e.bairro,
              e.nome_pai AS "nomePai",e.nome_mae AS "nomeMae",
              e.contacto_emergencia_nome AS "contactoEmergenciaNome",
              e.contacto_emergencia_telefone AS "contactoEmergenciaTelefone",
              e.foto_key AS "fotoKey",e.estado,e.observacoes,
              e.filial_id AS "filialId",f.nome AS "filialNome",
              e.criado_em AS "criadoEm",e.atualizado_em AS "atualizadoEm"
       FROM estudante e
       JOIN filial f ON f.id=e.filial_id
       WHERE e.id=$1`,
      [id],
    );
    const { fotoKey, ...rest } = rows[0];
    const principal = await this.db.query<Record<string, unknown>[]>(
      `SELECT matricula_id AS "matriculaId",matricula_codigo AS "matriculaCodigo",
              matricula_estado AS "matriculaEstado",
              categoria_id AS "categoriaId",categoria_codigo AS "categoriaCodigo",
              turma_id AS "turmaId",turma_codigo AS "turmaCodigo",
              turma_ano AS "turmaAno",valor_em_atraso AS "valorEmAtraso"
       FROM vw_estudante_listagem WHERE id=$1`,
      [id],
    );
    return {
      ...rest,
      fotoUrl: await this.fotoUrl(fotoKey as string | null),
      matricula: principal[0] ?? null,
    };
  }

  async resumo(id: string, actor: Actor, concessao?: Concessao) {
    await this.ownEstudante(id, actor, concessao);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT v.id,v.numero,v.nome_completo AS "nomeCompleto",
              v.doc_tipo AS "docTipo",v.doc_numero AS "docNumero",
              v.telefone,v.email,v.estado,v.foto_key AS "fotoKey",
              v.matricula_id AS "matriculaId",
              v.matricula_codigo AS "matriculaCodigo",
              v.matricula_estado AS "matriculaEstado",
              v.categoria_id AS "categoriaId",
              v.categoria_codigo AS "categoriaCodigo",
              v.turma_id AS "turmaId",v.turma_codigo AS "turmaCodigo",
              v.turma_ano AS "turmaAno",
              p.media_notas AS "mediaNotas",
              p.processo_carta_estado AS "processoCartaEstado",
              p.valor_liquido AS "valorLiquido",p.valor_pago AS "valorPago",
              p.valor_em_aberto AS "valorEmAberto",
              p.valor_em_atraso AS "valorEmAtraso"
       FROM vw_estudante_listagem v
       LEFT JOIN vw_progresso_matricula p ON p.matricula_id=v.matricula_id
       WHERE v.id=$1`,
      [id],
    );
    const { fotoKey, ...r } = rows[0];
    return {
      id: r.id,
      numero: r.numero,
      nomeCompleto: r.nomeCompleto,
      docTipo: r.docTipo,
      docNumero: r.docNumero,
      telefone: r.telefone,
      email: r.email,
      estado: r.estado,
      fotoUrl: await this.fotoUrl(fotoKey as string | null),
      matricula: r.matriculaId
        ? {
            id: r.matriculaId,
            codigo: r.matriculaCodigo,
            estado: r.matriculaEstado,
            categoriaId: r.categoriaId,
            categoriaCodigo: r.categoriaCodigo,
            turmaId: r.turmaId,
            turmaCodigo: r.turmaCodigo,
            turmaAno: r.turmaAno,
            mediaNotas: r.mediaNotas,
            processoCartaEstado: r.processoCartaEstado,
          }
        : null,
      financeiro: {
        valorLiquido: r.valorLiquido,
        valorPago: r.valorPago,
        valorEmAberto: r.valorEmAberto,
        valorEmAtraso: r.valorEmAtraso,
      },
    };
  }

  async editar(
    id: string,
    dto: AtualizarEstudanteDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownEstudante(id, actor, concessao);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE estudante SET
           nome_completo=COALESCE($2,nome_completo),
           data_nascimento=COALESCE($3,data_nascimento),
           genero=COALESCE($4,genero),
           estado_civil=COALESCE($5,estado_civil),
           nacionalidade=COALESCE($6,nacionalidade),
           naturalidade=COALESCE($7,naturalidade),
           doc_tipo=COALESCE($8,doc_tipo),
           doc_numero=COALESCE($9,doc_numero),
           doc_validade=COALESCE($10,doc_validade),
           nif=COALESCE($11,nif),
           email=COALESCE($12,email),
           telefone=COALESCE($13,telefone),
           telefone_alternativo=COALESCE($14,telefone_alternativo),
           endereco=COALESCE($15,endereco),
           provincia=COALESCE($16,provincia),
           municipio=COALESCE($17,municipio),
           bairro=COALESCE($18,bairro),
           nome_pai=COALESCE($19,nome_pai),
           nome_mae=COALESCE($20,nome_mae),
           contacto_emergencia_nome=COALESCE($21,contacto_emergencia_nome),
           contacto_emergencia_telefone=COALESCE($22,contacto_emergencia_telefone),
           observacoes=COALESCE($23,observacoes)
         WHERE id=$1`,
        [
          id,
          dto.nomeCompleto?.trim() ?? null,
          dto.dataNascimento ?? null,
          dto.genero ?? null,
          dto.estadoCivil ?? null,
          dto.nacionalidade ?? null,
          dto.naturalidade ?? null,
          dto.docTipo ?? null,
          dto.docNumero ? normalizarDoc(dto.docNumero) : null,
          dto.docValidade ?? null,
          dto.nif ?? null,
          dto.email ?? null,
          dto.telefone ?? null,
          dto.telefoneAlternativo ?? null,
          dto.endereco ?? null,
          dto.provincia ?? null,
          dto.municipio ?? null,
          dto.bairro ?? null,
          dto.nomePai ?? null,
          dto.nomeMae ?? null,
          dto.contactoEmergenciaNome ?? null,
          dto.contactoEmergenciaTelefone ?? null,
          dto.observacoes ?? null,
        ],
      );
      await this.audit(m, actor, 'estudante.editado', id, dto);
    });
    return this.detalhe(id, actor, concessao);
  }

  async atualizarEstado(
    id: string,
    dto: EstadoEstudanteDto,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownEstudante(id, actor, concessao);
    await this.db.transaction(async (m) => {
      await m.query('UPDATE estudante SET estado=$2 WHERE id=$1', [
        id,
        dto.estado,
      ]);
      await this.audit(m, actor, 'estudante.estado_alterado', id, dto);
    });
    return this.detalhe(id, actor, concessao);
  }

  async eliminar(id: string, actor: Actor, concessao?: Concessao) {
    await this.ownEstudante(id, actor, concessao);
    const pagos = await this.db.query<{ x: number }[]>(
      `SELECT 1 AS x FROM pagamento p
       JOIN pagamento_alocacao a ON a.pagamento_id=p.id
       JOIN cobranca c ON c.id=a.cobranca_id
       WHERE c.estudante_id=$1 AND p.estado='CONFIRMADO' LIMIT 1`,
      [id],
    );
    if (pagos.length)
      throw new ConflictException({
        codigo: 'ESTUDANTE_COM_PAGAMENTOS',
        message: 'O estudante tem pagamentos confirmados',
      });
    await this.db.transaction(async (m) => {
      await m.query('UPDATE estudante SET eliminado_em=now() WHERE id=$1', [
        id,
      ]);
      await this.audit(m, actor, 'estudante.eliminado', id, {});
    });
    return { id };
  }

  async foto(
    id: string,
    ficheiro: Express.Multer.File | undefined,
    actor: Actor,
    concessao?: Concessao,
  ) {
    const atual = await this.ownEstudante(id, actor, concessao);
    if (!ficheiro)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'Ficheiro em falta',
      });
    if (ficheiro.size > 2 * 1024 * 1024)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'A foto não pode exceder 2 MB',
      });
    const formato = detectarImagem(ficheiro.buffer);
    if (!formato)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'Formato de imagem não suportado',
      });
    const key = `escolas/${actor.escolaId}/estudantes/${randomUUID()}.${IMAGEM_EXTENSAO[formato]}`;
    await this.storage.put(key, ficheiro.buffer, {
      contentType: IMAGEM_CONTENT_TYPE[formato],
    });
    try {
      await this.db.transaction(async (m) => {
        await m.query('UPDATE estudante SET foto_key=$2 WHERE id=$1', [
          id,
          key,
        ]);
        await this.audit(m, actor, 'estudante.foto_alterada', id, { key });
      });
    } catch (erro) {
      await this.storage.delete(key).catch(() => undefined);
      throw erro;
    }
    if (atual.fotoKey)
      await this.storage.delete(atual.fotoKey).catch(() => undefined);
    return this.detalhe(id, actor, concessao);
  }

  async matriculas(
    id: string,
    page: number,
    limit: number,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownEstudante(id, actor, concessao);
    const [data, total] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT m.id,m.codigo,m.estado,m.data_matricula AS "dataMatricula",
                m.data_conclusao AS "dataConclusao",
                m.preco_acordado AS "precoAcordado",m.desconto,
                (m.preco_acordado-m.desconto)::numeric(14,2) AS "valorLiquido",
                c.id AS "categoriaId",c.codigo AS "categoriaCodigo",
                c.nome AS "categoriaNome",
                t.id AS "turmaId",t.codigo AS "turmaCodigo",t.ano AS "turmaAno"
         FROM matricula m
         JOIN categoria_carta c ON c.id=m.categoria_id
         LEFT JOIN matricula_turma mt ON mt.matricula_id=m.id AND mt.saida_em IS NULL
         LEFT JOIN turma t ON t.id=mt.turma_id
         WHERE m.escola_id=$1 AND m.estudante_id=$2 AND m.eliminado_em IS NULL
         ORDER BY m.data_matricula DESC,m.criado_em DESC
         LIMIT $3 OFFSET $4`,
        [actor.escolaId, id, limit, (page - 1) * limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM matricula
         WHERE escola_id=$1 AND estudante_id=$2 AND eliminado_em IS NULL`,
        [actor.escolaId, id],
      ),
    ]);
    return { data, meta: metaPaginacao(page, limit, Number(total[0].total)) };
  }

  async documentosEmitidos(
    id: string,
    page: number,
    limit: number,
    actor: Actor,
    concessao?: Concessao,
  ) {
    await this.ownEstudante(id, actor, concessao);
    const [data, total] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT id,tipo,numero,gerado_em AS "emitidoEm",
                CASE WHEN anulado_em IS NULL THEN 'EMITIDO' ELSE 'ANULADO' END AS estado
         FROM documento_emitido
         WHERE escola_id=$1 AND estudante_id=$2
         ORDER BY gerado_em DESC,id DESC
         LIMIT $3 OFFSET $4`,
        [actor.escolaId, id, limit, (page - 1) * limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM documento_emitido
         WHERE escola_id=$1 AND estudante_id=$2`,
        [actor.escolaId, id],
      ),
    ]);
    return { data, meta: metaPaginacao(page, limit, Number(total[0].total)) };
  }

  async progresso(id: string, actor: Actor, concessao?: Concessao) {
    await this.ownEstudante(id, actor, concessao);
    const matriculas = await this.db.query<{ id: string }[]>(
      `SELECT id FROM matricula WHERE escola_id=$1 AND estudante_id=$2
       AND eliminado_em IS NULL AND estado IN ('PENDENTE','ATIVA','SUSPENSA')
       ORDER BY data_matricula DESC,criado_em DESC LIMIT 1`,
      [actor.escolaId, id],
    );
    if (!matriculas.length) return null;
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT matricula_id AS "matriculaId",estudante_id AS "estudanteId",
              categoria_id AS "categoriaId",estado,
              aulas_teoricas_minimas AS "aulasTeoricasMinimas",
              aulas_praticas_minimas AS "aulasPraticasMinimas",
              aulas_teoricas_frequentadas AS "aulasTeoricasFrequentadas",
              aulas_praticas_realizadas AS "aulasPraticasRealizadas",
              aulas_praticas_agendadas AS "aulasPraticasAgendadas",
              percentual_teorico AS "percentualTeorico",
              percentual_pratico AS "percentualPratico",
              media_notas AS "mediaNotas",
              exame_teorico_aprovado AS "exameTeoricoAprovado",
              exame_pratico_aprovado AS "examePraticoAprovado",
              processo_carta_estado AS "processoCartaEstado",
              valor_liquido AS "valorLiquido",valor_pago AS "valorPago",
              valor_em_aberto AS "valorEmAberto",
              valor_em_atraso AS "valorEmAtraso"
       FROM vw_progresso_matricula WHERE matricula_id=$1`,
      [matriculas[0].id],
    );
    return rows[0] ?? null;
  }
}
