import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { metaPaginacao } from '../../common/db/consulta';
import type { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import type { Concessao } from '../acesso/resolver-permissoes';
import type {
  EnviarNotificacaoDto,
  NotificacoesQueryDto,
} from './notificacoes.controller';

type Actor = UtilizadorAutenticado;

const destinatario = `(
  n.utilizador_id=$2 OR n.estudante_id IN (
    SELECT e.id FROM estudante e WHERE e.escola_id=$1 AND e.utilizador_id=$2 AND e.eliminado_em IS NULL
  )
)`;
const campos = `n.id,n.utilizador_id AS "utilizadorId",n.estudante_id AS "estudanteId",
  n.canal,n.assunto,n.mensagem,n.estado,n.agendada_para AS "agendadaPara",
  n.enviada_em AS "enviadaEm",n.lida_em AS "lidaEm",n.criado_em AS "criadoEm"`;

@Injectable()
export class NotificacoesService {
  constructor(private readonly db: DataSource) {}

  private async entregarPendentes(actor: Actor) {
    await this.db.query(
      `UPDATE notificacao n SET estado='ENVIADA',enviada_em=now()
       WHERE n.escola_id=$1 AND ${destinatario}
         AND n.canal='INTERNA' AND n.estado='PENDENTE'
         AND n.agendada_para <= now()`,
      [actor.escolaId, actor.id],
    );
  }

  async listar(q: NotificacoesQueryDto, actor: Actor) {
    await this.entregarPendentes(actor);
    const valores: unknown[] = [actor.escolaId, actor.id];
    const filtro = `n.escola_id=$1 AND ${destinatario} AND n.estado IN ('ENVIADA','LIDA')${q.naoLidas === 'true' ? ' AND n.lida_em IS NULL' : ''}`;
    const [contagem] = await this.db.query<{ total: string }[]>(
      `SELECT count(*) AS total FROM notificacao n WHERE ${filtro}`,
      valores,
    );
    const data = await this.db.query<Record<string, unknown>[]>(
      `SELECT ${campos} FROM notificacao n WHERE ${filtro}
       ORDER BY n.criado_em DESC,n.id DESC LIMIT $3 OFFSET $4`,
      [...valores, q.limit, (q.page - 1) * q.limit],
    );
    return {
      data,
      meta: metaPaginacao(q.page, q.limit, Number(contagem.total)),
    };
  }

  async marcarLida(id: string, actor: Actor) {
    await this.entregarPendentes(actor);
    const rows = await this.db.query<Record<string, unknown>[]>(
      `UPDATE notificacao n SET estado='LIDA',lida_em=COALESCE(n.lida_em,now())
       WHERE n.id=$3 AND n.escola_id=$1 AND ${destinatario}
         AND n.estado IN ('ENVIADA','LIDA') RETURNING ${campos}`,
      [actor.escolaId, actor.id, id],
    );
    if (!rows.length) throw new NotFoundException('Notificação não encontrada');
    return rows[0];
  }

  async marcarTodasLidas(actor: Actor) {
    await this.entregarPendentes(actor);
    const rows = await this.db.query<{ id: string }[]>(
      `UPDATE notificacao n SET estado='LIDA',lida_em=now()
       WHERE n.escola_id=$1 AND ${destinatario}
         AND n.estado='ENVIADA' AND n.lida_em IS NULL RETURNING n.id`,
      [actor.escolaId, actor.id],
    );
    return { quantidade: rows.length };
  }

  async enviar(dto: EnviarNotificacaoDto, actor: Actor, concessao?: Concessao) {
    if (!!dto.utilizadorId === !!dto.estudanteId)
      throw new UnprocessableEntityException({
        codigo: 'DESTINATARIO_INVALIDO',
        message: 'Indique exatamente um destinatário',
      });
    if (!dto.mensagem?.trim())
      throw new UnprocessableEntityException({
        codigo: 'VALIDACAO',
        message: 'A mensagem é obrigatória',
      });
    if (!concessao) throw new NotFoundException('Destinatário não encontrado');
    let filialId: string | null = null;
    if (dto.estudanteId) {
      const rows = await this.db.query<
        { filialId: string; utilizadorId: string | null }[]
      >(
        `SELECT filial_id AS "filialId",utilizador_id AS "utilizadorId"
         FROM estudante WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
        [dto.estudanteId, actor.escolaId],
      );
      if (!rows.length)
        throw new NotFoundException('Destinatário não encontrado');
      if (!rows[0].utilizadorId)
        throw new UnprocessableEntityException({
          codigo: 'ESTUDANTE_SEM_ACESSO',
          message:
            'O estudante ainda não tem acesso para receber notificações internas',
        });
      filialId = rows[0].filialId;
      if (concessao.escopo === 'PROPRIO' && rows[0].utilizadorId !== actor.id)
        throw new NotFoundException('Destinatário não encontrado');
    } else {
      const rows = await this.db.query<{ id: string }[]>(
        `SELECT id FROM utilizador WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL`,
        [dto.utilizadorId, actor.escolaId],
      );
      if (!rows.length)
        throw new NotFoundException('Destinatário não encontrado');
      if (concessao.escopo === 'PROPRIO' && dto.utilizadorId !== actor.id)
        throw new NotFoundException('Destinatário não encontrado');
    }
    if (concessao.escopo === 'FILIAL') {
      const autorizado = dto.estudanteId
        ? concessao.filiais?.includes(filialId!)
        : (
            await this.db.query<{ id: string }[]>(
              `SELECT filial_id AS id FROM utilizador_filial WHERE utilizador_id=$1 AND filial_id=ANY($2::uuid[])`,
              [dto.utilizadorId, concessao.filiais ?? []],
            )
          ).length > 0;
      if (!autorizado)
        throw new NotFoundException('Destinatário não encontrado');
    }
    const agendada = dto.agendadaPara ? new Date(dto.agendadaPara) : null;
    const pendente = !!agendada && agendada.getTime() > Date.now();
    const [row] = await this.db.query<Record<string, unknown>[]>(
      `INSERT INTO notificacao (escola_id,utilizador_id,estudante_id,canal,assunto,mensagem,
        estado,agendada_para,enviada_em,criado_por)
       VALUES ($1,$2,$3,'INTERNA',$4,$5,$6,$7,$8,$9)
       RETURNING id,utilizador_id AS "utilizadorId",estudante_id AS "estudanteId",
         canal,assunto,mensagem,estado,agendada_para AS "agendadaPara",
         enviada_em AS "enviadaEm",lida_em AS "lidaEm",criado_em AS "criadoEm"`,
      [
        actor.escolaId,
        dto.utilizadorId ?? null,
        dto.estudanteId ?? null,
        dto.assunto?.trim() || null,
        dto.mensagem.trim(),
        pendente ? 'PENDENTE' : 'ENVIADA',
        agendada,
        pendente ? null : new Date(),
        actor.id,
      ],
    );
    return row;
  }
}
