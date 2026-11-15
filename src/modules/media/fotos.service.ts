import {
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import {
  IMAGEM_CONTENT_TYPE,
  IMAGEM_EXTENSAO,
  detectarImagem,
} from '../../common/utils/imagem';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import { STORAGE_PORT } from '../../infra/storage/storage.port';
import type { StoragePort } from '../../infra/storage/storage.port';
import { Concessao } from '../acesso/resolver-permissoes';

export type DonoFoto =
  'estudantes' | 'instrutores' | 'funcionarios' | 'veiculos' | 'utilizadores';
type Actor = UtilizadorAutenticado;
const tabelas: Record<DonoFoto, string> = {
  estudantes: 'estudante',
  instrutores: 'instrutor',
  funcionarios: 'funcionario',
  veiculos: 'veiculo',
  utilizadores: 'utilizador',
};
interface RegistoFoto {
  id: string;
  filialId: string | null;
  utilizadorId: string | null;
  fotoKey: string | null;
}

@Injectable()
export class FotosService {
  constructor(
    private readonly db: DataSource,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  private async registo(
    dono: DonoFoto,
    id: string,
    actor: Actor,
    concessao?: Concessao,
  ) {
    const tabela = tabelas[dono];
    const rows = await this.db.query<RegistoFoto[]>(
      dono === 'utilizadores'
        ? `SELECT u.id,NULL::uuid AS "filialId",u.id AS "utilizadorId",u.foto_key AS "fotoKey" FROM utilizador u WHERE u.id=$1 AND u.escola_id=$2 AND u.tipo='ESCOLA' AND u.eliminado_em IS NULL`
        : `SELECT r.id,r.filial_id AS "filialId",${dono === 'veiculos' ? 'NULL::uuid' : 'r.utilizador_id'} AS "utilizadorId",r.foto_key AS "fotoKey" FROM ${tabela} r WHERE r.id=$1 AND r.escola_id=$2 AND r.eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException('Registo não encontrado');
    const atual = rows[0];
    if (concessao?.escopo === 'FILIAL' && dono === 'utilizadores') {
      const filiais = await this.db.query<{ id: string }[]>(
        `SELECT filial_id AS id FROM utilizador_filial WHERE utilizador_id=$1 AND filial_id=ANY($2::uuid[]) LIMIT 1`,
        [id, concessao.filiais ?? []],
      );
      if (!filiais.length)
        throw new NotFoundException('Registo não encontrado');
    } else if (concessao?.escopo === 'PROPRIO' && dono === 'veiculos') {
      const proprio = await this.db.query<{ id: string }[]>(
        `SELECT ap.id FROM aula_pratica ap JOIN instrutor i ON i.id=ap.instrutor_id WHERE ap.veiculo_id=$1 AND ap.escola_id=$2 AND i.utilizador_id=$3 LIMIT 1`,
        [id, actor.escolaId, actor.id],
      );
      if (!proprio.length)
        throw new NotFoundException('Registo não encontrado');
    } else if (concessao && concessao.escopo !== 'ESCOLA') {
      garantirEscopoEscrita(
        concessao,
        atual.filialId ?? '',
        atual.utilizadorId === actor.id,
      );
    }
    return atual;
  }

  async ler(dono: DonoFoto, id: string, actor: Actor, concessao?: Concessao) {
    const atual = await this.registo(dono, id, actor, concessao);
    if (!atual.fotoKey) throw new NotFoundException('Imagem não encontrada');
    const buffer = await this.storage.getBuffer(atual.fotoKey);
    const formato = detectarImagem(buffer);
    if (!formato) throw new NotFoundException('Imagem não encontrada');
    return { buffer, contentType: IMAGEM_CONTENT_TYPE[formato] };
  }

  async enviar(
    dono: DonoFoto,
    id: string,
    ficheiro: Express.Multer.File | undefined,
    actor: Actor,
    concessao?: Concessao,
  ) {
    const atual = await this.registo(dono, id, actor, concessao);
    if (!ficheiro?.buffer?.length)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'Selecione uma imagem',
      });
    if (ficheiro.size > 2 * 1024 * 1024)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'A imagem não pode exceder 2 MB',
      });
    const formato = detectarImagem(ficheiro.buffer);
    if (!formato)
      throw new UnprocessableEntityException({
        codigo: 'FICHEIRO_INVALIDO',
        message: 'Use PNG, JPEG ou WebP',
      });
    const key = `escolas/${actor.escolaId}/${dono}/${id}/${randomUUID()}.${IMAGEM_EXTENSAO[formato]}`;
    await this.storage.put(key, ficheiro.buffer, {
      contentType: IMAGEM_CONTENT_TYPE[formato],
    });
    try {
      await this.db.transaction(async (m) => {
        await m.query(
          `UPDATE ${tabelas[dono]} SET foto_key=$1,atualizado_em=now() WHERE id=$2 AND escola_id=$3`,
          [key, id, actor.escolaId],
        );
        await m.query(
          `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,dados_depois) VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            actor.escolaId,
            actor.id,
            'FOTO_ATUALIZADA',
            tabelas[dono],
            id,
            JSON.stringify({ fotoKey: key }),
          ],
        );
      });
    } catch (erro) {
      await this.storage.delete(key).catch(() => undefined);
      throw erro;
    }
    if (atual.fotoKey)
      await this.storage.delete(atual.fotoKey).catch(() => undefined);
    return { id, fotoUrl: await this.storage.getSignedUrl(key, 3600) };
  }
}
