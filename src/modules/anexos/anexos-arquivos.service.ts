import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import { DataSource, EntityManager } from 'typeorm';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { Concessao } from '../acesso/resolver-permissoes';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import { metaPaginacao } from '../../common/db/consulta';
import { STORAGE_PORT } from '../../infra/storage/storage.port';
import type { StoragePort } from '../../infra/storage/storage.port';
import { detectarAnexo } from '../../common/utils/anexo';
import {
  AnexosQueryDto,
  CarregarAnexoDto,
  ValidarAnexoDto,
} from './dto/anexos.dto';

type Actor = UtilizadorAutenticado;
type Dono = 'ESTUDANTE' | 'INSTRUTOR' | 'VEICULO';

interface AnexoRow {
  id: string;
  ficheiroKey: string;
  nomeOriginal: string | null;
  mimeType: string | null;
  tamanhoBytes: number | null;
  validade: string | null;
  estado: string;
  observacao: string | null;
  criadoEm: Date;
  validadoEm: Date | null;
  tipoDocumentoId: string;
  tipoCodigo: string;
  tipoNome: string;
  sensivel: boolean;
  estudanteId: string | null;
  estudanteFilialId: string | null;
  estudanteUtilizadorId: string | null;
  instrutorId: string | null;
  instrutorFilialId: string | null;
  veiculoFilialId: string | null;
}

const COLUNA_DONO: Record<Dono, string> = {
  ESTUDANTE: 'estudante_id',
  INSTRUTOR: 'instrutor_id',
  VEICULO: 'veiculo_id',
};

@Injectable()
export class AnexosArquivosService {
  constructor(
    private readonly db: DataSource,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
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
       VALUES ($1,$2,$3,'anexo',$4,$5)`,
      [actor.escolaId, actor.id, acao, id, JSON.stringify(dados)],
    );
  }

  private async ownDono(
    dono: Dono,
    id: string,
    actor: Actor,
    concessao?: Concessao,
    m: DataSource | EntityManager = this.db,
  ): Promise<{ filialId: string }> {
    if (dono === 'ESTUDANTE') {
      const rows = await m.query<
        { filialId: string; utilizadorId: string | null }[]
      >(
        `SELECT filial_id AS "filialId",utilizador_id AS "utilizadorId"
         FROM estudante WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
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
    if (dono === 'INSTRUTOR') {
      const rows = await m.query<{ filialId: string }[]>(
        `SELECT filial_id AS "filialId" FROM instrutor
         WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
        [id, actor.escolaId],
      );
      if (!rows.length) throw new NotFoundException();
      const row = rows[0];
      if (concessao) garantirEscopoEscrita(concessao, row.filialId, false);
      return row;
    }
    const rows = await m.query<{ filialId: string }[]>(
      `SELECT filial_id AS "filialId" FROM veiculo
       WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    const row = rows[0];
    if (concessao) garantirEscopoEscrita(concessao, row.filialId, false);
    return row;
  }

  private async ownAnexo(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    m: DataSource | EntityManager = this.db,
  ): Promise<AnexoRow> {
    const rows = await m.query<AnexoRow[]>(
      `SELECT a.id,a.ficheiro_key AS "ficheiroKey",
              a.nome_original AS "nomeOriginal",a.mime_type AS "mimeType",
              a.tamanho_bytes::int AS "tamanhoBytes",a.validade,a.estado,
              a.observacao,a.criado_em AS "criadoEm",
              a.validado_em AS "validadoEm",
              t.id AS "tipoDocumentoId",t.codigo AS "tipoCodigo",
              t.nome AS "tipoNome",t.sensivel,
              e.id AS "estudanteId",e.filial_id AS "estudanteFilialId",
              e.utilizador_id AS "estudanteUtilizadorId",
              i.id AS "instrutorId",i.filial_id AS "instrutorFilialId",
              v.filial_id AS "veiculoFilialId"
       FROM anexo a
       JOIN tipo_documento t ON t.id=a.tipo_documento_id
       LEFT JOIN estudante e ON e.id=a.estudante_id
       LEFT JOIN instrutor i ON i.id=a.instrutor_id
       LEFT JOIN veiculo v ON v.id=a.veiculo_id
       WHERE a.id=$1 AND a.escola_id=$2 AND a.eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    const row = rows[0];
    if (concessao) {
      if (row.estudanteId) {
        garantirEscopoEscrita(
          concessao,
          row.estudanteFilialId ?? '',
          row.estudanteUtilizadorId === actor.id,
        );
      } else if (row.instrutorId) {
        garantirEscopoEscrita(concessao, row.instrutorFilialId ?? '', false);
      } else {
        garantirEscopoEscrita(concessao, row.veiculoFilialId ?? '', false);
      }
    }
    return row;
  }

  private mascarar(
    row: Record<string, unknown>,
    sensivel: boolean,
    temSensivel: boolean,
  ): Record<string, unknown> {
    if (!sensivel || temSensivel) return { ...row, mascarado: false };
    return {
      ...row,
      nomeOriginal: null,
      mimeType: null,
      tamanhoBytes: null,
      criadoEm: null,
      validadoEm: null,
      mascarado: true,
    };
  }

  private async checklistEstudante(
    id: string,
    q: AnexosQueryDto,
    actor: Actor,
    temSensivel: boolean,
  ) {
    const params: unknown[] = [actor.escolaId, id];
    let filtro = '';
    if (q.tipoDocumentoId) {
      params.push(q.tipoDocumentoId);
      filtro = ` AND t.id=$${params.length}`;
    }
    const countParams: unknown[] = [actor.escolaId];
    let countFiltro = '';
    if (q.tipoDocumentoId) {
      countParams.push(q.tipoDocumentoId);
      countFiltro = ` AND t.id=$${countParams.length}`;
    }
    const [linhas, total] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT t.id AS "tipoDocumentoId",t.codigo AS "tipoCodigo",
                t.nome AS "tipoNome",t.obrigatorio,
                t.tem_validade AS "temValidade",t.sensivel,t.ordem,
                a.id AS "anexoId",
                a.nome_original AS "anexoNomeOriginal",
                a.mime_type AS "anexoMimeType",
                a.tamanho_bytes::int AS "anexoTamanhoBytes",
                a.validade AS "anexoValidade",
                a.estado AS "anexoEstado",
                a.criado_em AS "anexoCriadoEm",
                (a.validade IS NOT NULL AND a.validade < f_hoje()) AS "anexoExpirado"
         FROM tipo_documento t
         LEFT JOIN LATERAL (
           SELECT * FROM anexo a
           WHERE a.estudante_id=$2 AND a.tipo_documento_id=t.id
             AND a.eliminado_em IS NULL
           ORDER BY a.criado_em DESC LIMIT 1
         ) a ON true
         WHERE t.escola_id=$1 AND t.aplica_a='ESTUDANTE' AND t.ativo=true
           ${filtro}
         ORDER BY t.ordem,t.nome
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM tipo_documento t
         WHERE t.escola_id=$1 AND t.aplica_a='ESTUDANTE' AND t.ativo=true ${countFiltro}`,
        countParams,
      ),
    ]);
    const data = linhas.map((r) => {
      const anexo = r.anexoId
        ? this.mascarar(
            {
              id: r.anexoId,
              nomeOriginal: r.anexoNomeOriginal,
              mimeType: r.anexoMimeType,
              tamanhoBytes: r.anexoTamanhoBytes,
              validade: r.anexoValidade,
              estado: r.anexoEstado,
              criadoEm: r.anexoCriadoEm,
              expirado: r.anexoExpirado,
            },
            r.sensivel as boolean,
            temSensivel,
          )
        : null;
      return {
        tipoDocumentoId: r.tipoDocumentoId,
        codigo: r.tipoCodigo,
        nome: r.tipoNome,
        obrigatorio: r.obrigatorio,
        temValidade: r.temValidade,
        sensivel: r.sensivel,
        ordem: r.ordem,
        anexo,
      };
    });
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(total[0].total)),
    };
  }

  async listar(
    dono: Dono,
    id: string,
    q: AnexosQueryDto,
    actor: Actor,
    concessao?: Concessao,
    temSensivel = false,
  ) {
    await this.ownDono(dono, id, actor, concessao);
    if (dono === 'ESTUDANTE')
      return this.checklistEstudante(id, q, actor, temSensivel);
    const params: unknown[] = [actor.escolaId, id];
    let where = `a.escola_id=$1 AND a.${COLUNA_DONO[dono]}=$2
      AND a.eliminado_em IS NULL`;
    if (q.tipoDocumentoId) {
      params.push(q.tipoDocumentoId);
      where += ` AND a.tipo_documento_id=$${params.length}`;
    }
    const [linhas, total] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT a.id,a.tipo_documento_id AS "tipoDocumentoId",
                t.codigo AS "tipoCodigo",t.nome AS "tipoNome",t.sensivel,
                a.nome_original AS "nomeOriginal",a.mime_type AS "mimeType",
                a.tamanho_bytes::int AS "tamanhoBytes",a.validade,a.estado,
                a.observacao,a.criado_em AS "criadoEm",
                a.validado_em AS "validadoEm",
                (a.validade IS NOT NULL AND a.validade < f_hoje()) AS "expirado"
         FROM anexo a JOIN tipo_documento t ON t.id=a.tipo_documento_id
         WHERE ${where}
         ORDER BY a.criado_em DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM anexo a WHERE ${where}`,
        params,
      ),
    ]);
    return {
      data: linhas.map(({ sensivel, ...r }) =>
        this.mascarar(r, sensivel as boolean, temSensivel),
      ),
      meta: metaPaginacao(q.page, q.limit, Number(total[0].total)),
    };
  }

  async carregar(
    dono: Dono,
    id: string,
    dto: CarregarAnexoDto,
    ficheiro: Express.Multer.File | undefined,
    actor: Actor,
    concessao?: Concessao,
    temSensivel = false,
  ) {
    await this.ownDono(dono, id, actor, concessao);
    const tipos = await this.db.query<
      { id: string; aplicaA: string; temValidade: boolean; ativo: boolean }[]
    >(
      `SELECT id,aplica_a AS "aplicaA",tem_validade AS "temValidade",ativo
       FROM tipo_documento WHERE id=$1 AND escola_id=$2`,
      [dto.tipoDocumentoId, actor.escolaId],
    );
    if (!tipos.length) throw new NotFoundException();
    const tipo = tipos[0];
    if (!tipo.ativo || tipo.aplicaA !== dono)
      throw new UnprocessableEntityException({
        codigo: 'ANEXO_TIPO_INVALIDO',
        message: 'Tipo de documento inválido para este dono',
      });
    if (tipo.temValidade && !dto.validade)
      throw new UnprocessableEntityException({
        codigo: 'VALIDACAO',
        message: 'A validade é obrigatória para este tipo de documento',
      });
    if (!ficheiro)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'Ficheiro em falta',
      });
    if (ficheiro.size > 5 * 1024 * 1024)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'O anexo não pode exceder 5 MB',
      });
    const formato = detectarAnexo(ficheiro.buffer);
    if (!formato)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'Formato não suportado (PDF, JPEG, PNG ou WEBP)',
      });
    const key = `escolas/${actor.escolaId}/anexos/${randomUUID()}.${formato.extensao}`;
    await this.storage.put(key, ficheiro.buffer, {
      contentType: formato.mimeType,
    });
    let anexoId: string;
    try {
      anexoId = await this.db.transaction(async (m) => {
        const rows = await m.query<{ id: string }[]>(
          `INSERT INTO anexo (escola_id,tipo_documento_id,${COLUNA_DONO[dono]},
             ficheiro_key,nome_original,mime_type,tamanho_bytes,validade,
             estado,carregado_por)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'PENDENTE',$9) RETURNING id`,
          [
            actor.escolaId,
            dto.tipoDocumentoId,
            id,
            key,
            ficheiro.originalname?.slice(0, 255) ?? null,
            formato.mimeType,
            ficheiro.size,
            dto.validade ?? null,
            actor.id,
          ],
        );
        await this.audit(m, actor, 'anexo.carregado', rows[0].id, {
          dono,
          donoId: id,
          tipoDocumentoId: dto.tipoDocumentoId,
          validade: dto.validade ?? null,
        });
        return rows[0].id;
      });
    } catch (erro) {
      await this.storage.delete(key).catch(() => undefined);
      throw erro;
    }
    return this.detalheAnexo(anexoId, temSensivel);
  }

  async detalheAnexo(id: string, temSensivel = false) {
    const rows = await this.db.query<Record<string, unknown>[]>(
      `SELECT a.id,a.tipo_documento_id AS "tipoDocumentoId",
              t.codigo AS "tipoCodigo",t.nome AS "tipoNome",t.sensivel,
              a.nome_original AS "nomeOriginal",a.mime_type AS "mimeType",
              a.tamanho_bytes::int AS "tamanhoBytes",a.validade,a.estado,
              a.observacao,a.criado_em AS "criadoEm",
              a.validado_em AS "validadoEm",
              (a.validade IS NOT NULL AND a.validade < f_hoje()) AS "expirado"
       FROM anexo a JOIN tipo_documento t ON t.id=a.tipo_documento_id
       WHERE a.id=$1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException();
    const { sensivel, ...r } = rows[0];
    return this.mascarar(r, sensivel as boolean, temSensivel);
  }

  async ficheiro(
    id: string,
    actor: Actor,
    concessao?: Concessao,
    temSensivel = false,
  ): Promise<{
    stream: Readable;
    mimeType: string | null;
    nomeOriginal: string | null;
  }> {
    const anexo = await this.ownAnexo(id, actor, concessao);
    if (anexo.sensivel && !temSensivel)
      throw new ForbiddenException({
        codigo: 'SEM_PERMISSAO',
        message: 'Sem permissão para aceder a documento sensível',
      });
    return {
      stream: await this.storage.getStream(anexo.ficheiroKey),
      mimeType: anexo.mimeType,
      nomeOriginal: anexo.nomeOriginal,
    };
  }

  async validar(
    id: string,
    dto: ValidarAnexoDto,
    actor: Actor,
    concessao?: Concessao,
    temSensivel = false,
  ) {
    await this.ownAnexo(id, actor, concessao);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE anexo SET estado=$2,observacao=COALESCE($3,observacao),
           validado_por=$4,validado_em=now()
         WHERE id=$1`,
        [id, dto.estado, dto.observacao ?? null, actor.id],
      );
      await this.audit(m, actor, 'anexo.validado', id, dto);
    });
    return this.detalheAnexo(id, temSensivel);
  }

  async eliminar(id: string, actor: Actor, concessao?: Concessao) {
    await this.ownAnexo(id, actor, concessao);
    await this.db.transaction(async (m) => {
      await m.query('UPDATE anexo SET eliminado_em=now() WHERE id=$1', [id]);
      await this.audit(m, actor, 'anexo.eliminado', id, {});
    });
    return { id };
  }
}
