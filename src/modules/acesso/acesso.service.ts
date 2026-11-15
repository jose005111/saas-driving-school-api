import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Inject,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { hash } from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { PaginacaoQueryDto } from '../../common/dto/paginacao-query.dto';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { PermissoesService } from './permissoes.service';
import { Concessao, Escopo } from './resolver-permissoes';
import {
  CriarUtilizadorDto,
  EditarUtilizadorDto,
  ExcecaoPermissaoDto,
  PerfilAtribuidoDto,
  PermissaoAtribuidaDto,
  CriarPerfilDto,
  EditarPerfilDto,
  PerfisQueryDto,
} from './dto/acesso.dto';
import { PERMISSOES_CATALOGO } from './permissoes.catalogo';
import { STORAGE_PORT } from '../../infra/storage/storage.port';
import type { StoragePort } from '../../infra/storage/storage.port';

type Actor = UtilizadorAutenticado;
interface PerfilRow {
  id: string;
  escola_id: string;
  protegido: boolean;
  chave: string | null;
  nome: string;
}
const scope: Record<Escopo, number> = { PROPRIO: 1, FILIAL: 2, ESCOLA: 3 };

@Injectable()
export class AcessoService {
  constructor(
    private readonly db: DataSource,
    private readonly permissoes: PermissoesService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}
  private fotoUrl(key: string | null): Promise<string | null> {
    return key ? this.storage.getSignedUrl(key, 3600) : Promise.resolve(null);
  }
  private async audit(
    m: EntityManager,
    actor: Actor,
    acao: string,
    entidade: string,
    id: string,
    dados: object,
  ) {
    await m.query(
      `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,dados_depois)
      VALUES ($1,$2,$3,$4,$5,$6)`,
      [actor.escolaId, actor.id, acao, entidade, id, JSON.stringify(dados)],
    );
  }
  private async ownUser(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string; ativo: boolean }[]>(
      `SELECT id,ativo FROM utilizador WHERE id=$1 AND escola_id=$2 AND tipo='ESCOLA' AND eliminado_em IS NULL`,
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    return rows[0];
  }
  private async ownProfile(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<PerfilRow[]>(
      'SELECT id,escola_id,protegido,chave,nome FROM perfil WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL',
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
    return rows[0];
  }
  private async ownFilial(
    id: string,
    actor: Actor,
    m: DataSource | EntityManager = this.db,
  ) {
    const rows = await m.query<{ id: string }[]>(
      'SELECT id FROM filial WHERE id=$1 AND escola_id=$2 AND eliminado_em IS NULL',
      [id, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException();
  }
  private assertGrant(
    mapa: Map<string, Concessao>,
    codigo: string,
    escopo: Escopo,
    filialId?: string,
    filiaisDestino?: string[],
  ) {
    const atual = mapa.get(codigo);
    if (
      !atual ||
      scope[atual.escopo] < scope[escopo] ||
      (atual.escopo === 'FILIAL' &&
        escopo === 'FILIAL' &&
        (filialId
          ? !atual.filiais?.includes(filialId)
          : !!filiaisDestino?.some((f) => !atual.filiais?.includes(f))))
    )
      throw new ForbiddenException({
        codigo: 'ESCALADA_DE_PRIVILEGIOS',
        message: 'Não pode conceder esta permissão ou escopo',
      });
  }
  private async validatePermissions(
    items: PermissaoAtribuidaDto[],
    actor: Actor,
  ) {
    const mapa = await this.permissoes.efetivas(actor.id);
    const seen = new Set<string>();
    for (const item of items) {
      if (seen.has(item.codigo))
        throw new ConflictException({
          codigo: 'REGISTO_DUPLICADO',
          message: 'Permissão repetida',
        });
      seen.add(item.codigo);
      if (!PERMISSOES_CATALOGO.some((p) => p.codigo === item.codigo))
        throw new NotFoundException('Permissão não encontrada');
      this.assertGrant(mapa, item.codigo, item.escopo);
    }
  }
  private async validateProfiles(
    items: PerfilAtribuidoDto[],
    actor: Actor,
    filiaisDestino: string[],
    m: DataSource | EntityManager = this.db,
  ) {
    const mapa = await this.permissoes.efetivas(actor.id);
    const seen = new Set<string>();
    for (const item of items) {
      const key = `${item.perfilId}:${item.filialId ?? ''}`;
      if (seen.has(key))
        throw new ConflictException({
          codigo: 'REGISTO_DUPLICADO',
          message: 'Perfil repetido',
        });
      seen.add(key);
      const perfil = await this.ownProfile(item.perfilId, actor, m);
      if (item.filialId) await this.ownFilial(item.filialId, actor, m);
      if (perfil.chave === 'ADMINISTRADOR' && !item.filialId) {
        for (const p of PERMISSOES_CATALOGO)
          this.assertGrant(mapa, p.codigo, 'ESCOLA');
      } else {
        const grants = await m.query<{ codigo: string; escopo: Escopo }[]>(
          `SELECT p.codigo,pp.escopo FROM perfil_permissao pp JOIN permissao p ON p.id=pp.permissao_id WHERE pp.perfil_id=$1`,
          [perfil.id],
        );
        for (const grant of grants)
          this.assertGrant(
            mapa,
            grant.codigo,
            item.filialId && grant.escopo === 'ESCOLA'
              ? 'FILIAL'
              : grant.escopo,
            item.filialId,
            filiaisDestino,
          );
      }
    }
  }
  private async bump(m: EntityManager, id: string) {
    await m.query(
      'UPDATE utilizador SET perm_version=perm_version+1 WHERE id=$1',
      [id],
    );
    this.permissoes.invalidate(id);
  }
  async utilizadores(
    q: PaginacaoQueryDto,
    actor: Actor,
    search?: string,
    ativo?: boolean,
    perfilId?: string,
    filialId?: string,
  ) {
    if (perfilId) await this.ownProfile(perfilId, actor);
    if (filialId) await this.ownFilial(filialId, actor);
    const params: unknown[] = [actor.escolaId];
    let where = `u.escola_id=$1 AND u.tipo='ESCOLA' AND u.eliminado_em IS NULL`;
    if (search) {
      params.push(`%${search}%`);
      where += ` AND (u.nome ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
    }
    if (ativo !== undefined) {
      params.push(ativo);
      where += ` AND u.ativo=$${params.length}`;
    }
    if (perfilId) {
      params.push(perfilId);
      where += ` AND EXISTS (SELECT 1 FROM utilizador_perfil x WHERE x.utilizador_id=u.id AND x.perfil_id=$${params.length})`;
    }
    if (filialId) {
      params.push(filialId);
      where += ` AND EXISTS (SELECT 1 FROM utilizador_filial x WHERE x.utilizador_id=u.id AND x.filial_id=$${params.length})`;
    }
    const count = await this.db.query<{ total: string }[]>(
      `SELECT count(*) AS total FROM utilizador u WHERE ${where}`,
      params,
    );
    const data = await this.db.query<Record<string, unknown>[]>(
      `SELECT u.id,u.nome,u.email,u.telefone,u.ativo,u.foto_key AS "fotoKey",u.deve_alterar_senha AS "deveAlterarSenha"
      FROM utilizador u WHERE ${where} ORDER BY u.nome LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, q.limit, (q.page - 1) * q.limit],
    );
    const total = Number(count[0].total);
    const linhas = await Promise.all(
      data.map(async ({ fotoKey, ...rest }) => ({
        ...rest,
        fotoUrl: await this.fotoUrl(fotoKey as string | null),
      })),
    );
    return {
      data: linhas,
      meta: {
        page: q.page,
        limit: q.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / q.limit)),
        hasNext: q.page * q.limit < total,
        hasPrev: q.page > 1,
      },
    };
  }
  async utilizador(id: string, actor: Actor) {
    await this.ownUser(id, actor);
    const [rows, perfis, filiais, permissoes] = await Promise.all([
      this.db.query<(Record<string, unknown> & { fotoKey: string | null })[]>(
        `SELECT id,nome,email,telefone,ativo,foto_key AS "fotoKey",deve_alterar_senha AS "deveAlterarSenha",perm_version AS "permVersion" FROM utilizador WHERE id=$1`,
        [id],
      ),
      this.db.query<Record<string, unknown>[]>(
        `SELECT p.id,p.chave,p.nome,up.filial_id AS "filialId" FROM utilizador_perfil up JOIN perfil p ON p.id=up.perfil_id WHERE up.utilizador_id=$1`,
        [id],
      ),
      this.db.query<Record<string, unknown>[]>(
        `SELECT f.id,f.nome FROM utilizador_filial uf JOIN filial f ON f.id=uf.filial_id WHERE uf.utilizador_id=$1`,
        [id],
      ),
      this.db.query<Record<string, unknown>[]>(
        `SELECT p.codigo,x.efeito,x.escopo,x.motivo,x.expira_em AS "expiraEm" FROM utilizador_permissao x JOIN permissao p ON p.id=x.permissao_id WHERE x.utilizador_id=$1`,
        [id],
      ),
    ]);
    const { fotoKey, ...utilizador } = rows[0];
    return {
      ...utilizador,
      fotoUrl: await this.fotoUrl(fotoKey),
      perfis,
      filiais,
      permissoes,
    };
  }
  async criarUtilizador(dto: CriarUtilizadorDto, actor: Actor) {
    await this.validateProfiles(dto.perfis, actor, dto.filiais);
    for (const filial of dto.filiais) await this.ownFilial(filial, actor);
    const senha = `A!${randomBytes(16).toString('base64url').slice(0, 14)}`;
    const senhaHash = await hash(senha, 12);
    const id = await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO utilizador (escola_id,tipo,nome,email,telefone,senha_hash)
        VALUES ($1,'ESCOLA',$2,$3,$4,$5) RETURNING id`,
        [
          actor.escolaId,
          dto.nome,
          dto.email.toLowerCase(),
          dto.telefone ?? null,
          senhaHash,
        ],
      );
      for (const p of dto.perfis)
        await m.query(
          `INSERT INTO utilizador_perfil (utilizador_id,perfil_id,filial_id,criado_por) VALUES ($1,$2,$3,$4)`,
          [rows[0].id, p.perfilId, p.filialId ?? null, actor.id],
        );
      for (const f of dto.filiais)
        await m.query(
          `INSERT INTO utilizador_filial (utilizador_id,filial_id) VALUES ($1,$2)`,
          [rows[0].id, f],
        );
      await this.audit(
        m,
        actor,
        'utilizador.criado',
        'utilizador',
        rows[0].id,
        { nome: dto.nome, email: dto.email },
      );
      return rows[0].id;
    });
    return { id, senhaTemporaria: senha };
  }
  async editarUtilizador(id: string, dto: EditarUtilizadorDto, actor: Actor) {
    await this.ownUser(id, actor);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE utilizador SET nome=COALESCE($2,nome),email=COALESCE($3,email),telefone=COALESCE($4,telefone)
        WHERE id=$1`,
        [
          id,
          dto.nome ?? null,
          dto.email?.toLowerCase() ?? null,
          dto.telefone ?? null,
        ],
      );
      await this.audit(m, actor, 'utilizador.editado', 'utilizador', id, dto);
    });
    return this.utilizador(id, actor);
  }
  async estadoUtilizador(id: string, ativo: boolean, actor: Actor) {
    await this.ownUser(id, actor);
    return this.db.transaction(async (m) => {
      if (!ativo) await this.assertLastAdmin(m, id, actor);
      await m.query(
        'UPDATE utilizador SET ativo=$2,perm_version=perm_version+1 WHERE id=$1',
        [id, ativo],
      );
      this.permissoes.invalidate(id);
      if (!ativo)
        await m.query(
          'UPDATE sessao_refresh_token SET revogado_em=now() WHERE utilizador_id=$1 AND revogado_em IS NULL',
          [id],
        );
      await this.audit(m, actor, 'utilizador.estado', 'utilizador', id, {
        ativo,
      });
      return { id, ativo };
    });
  }
  private async assertLastAdmin(m: EntityManager, id: string, actor: Actor) {
    const admins = await m.query<{ id: string }[]>(
      `SELECT u.id FROM utilizador u JOIN utilizador_perfil up ON up.utilizador_id=u.id
      JOIN perfil p ON p.id=up.perfil_id WHERE u.escola_id=$1 AND u.ativo=true AND u.eliminado_em IS NULL
      AND p.chave='ADMINISTRADOR' AND up.filial_id IS NULL FOR UPDATE OF u`,
      [actor.escolaId],
    );
    if (admins.length === 1 && admins[0].id === id)
      throw new ConflictException({
        codigo: 'ULTIMO_ADMINISTRADOR',
        message: 'A escola precisa de um administrador ativo',
      });
  }
  async redefinirSenha(id: string, actor: Actor) {
    await this.ownUser(id, actor);
    const senha = `A!${randomBytes(16).toString('base64url').slice(0, 14)}`;
    const senhaHash = await hash(senha, 12);
    await this.db.transaction(async (m) => {
      await m.query(
        'UPDATE utilizador SET senha_hash=$2,deve_alterar_senha=true,perm_version=perm_version+1 WHERE id=$1',
        [id, senhaHash],
      );
      this.permissoes.invalidate(id);
      await m.query(
        'UPDATE sessao_refresh_token SET revogado_em=now() WHERE utilizador_id=$1 AND revogado_em IS NULL',
        [id],
      );
      await this.audit(
        m,
        actor,
        'utilizador.senha_redefinida',
        'utilizador',
        id,
        {},
      );
    });
    return { senhaTemporaria: senha };
  }
  async substituirPerfis(
    id: string,
    items: PerfilAtribuidoDto[],
    actor: Actor,
  ) {
    await this.ownUser(id, actor);
    const filiais = await this.db.query<{ filial_id: string }[]>(
      'SELECT filial_id FROM utilizador_filial WHERE utilizador_id=$1',
      [id],
    );
    await this.validateProfiles(
      items,
      actor,
      filiais.map((f) => f.filial_id),
    );
    await this.db.transaction(async (m) => {
      const novosAdmins = await m.query<{ id: string }[]>(
        `SELECT id FROM perfil WHERE escola_id=$1 AND chave='ADMINISTRADOR' AND eliminado_em IS NULL`,
        [actor.escolaId],
      );
      if (!items.some((p) => p.perfilId === novosAdmins[0]?.id && !p.filialId))
        await this.assertLastAdmin(m, id, actor);
      await m.query('DELETE FROM utilizador_perfil WHERE utilizador_id=$1', [
        id,
      ]);
      for (const p of items)
        await m.query(
          'INSERT INTO utilizador_perfil (utilizador_id,perfil_id,filial_id,criado_por) VALUES ($1,$2,$3,$4)',
          [id, p.perfilId, p.filialId ?? null, actor.id],
        );
      await this.bump(m, id);
      await this.audit(
        m,
        actor,
        'utilizador.perfis_alterados',
        'utilizador',
        id,
        { perfis: items },
      );
    });
    return this.utilizador(id, actor);
  }
  async substituirFiliais(id: string, items: string[], actor: Actor) {
    await this.ownUser(id, actor);
    for (const filial of items) await this.ownFilial(filial, actor);
    const perfis = await this.db.query<
      { perfil_id: string; filial_id: string | null }[]
    >(
      'SELECT perfil_id,filial_id FROM utilizador_perfil WHERE utilizador_id=$1',
      [id],
    );
    await this.validateProfiles(
      perfis.map((p) => ({
        perfilId: p.perfil_id,
        filialId: p.filial_id ?? undefined,
      })),
      actor,
      items,
    );
    await this.db.transaction(async (m) => {
      await m.query('DELETE FROM utilizador_filial WHERE utilizador_id=$1', [
        id,
      ]);
      for (const f of items)
        await m.query(
          'INSERT INTO utilizador_filial (utilizador_id,filial_id) VALUES ($1,$2)',
          [id, f],
        );
      await this.bump(m, id);
      await this.audit(
        m,
        actor,
        'utilizador.filiais_alteradas',
        'utilizador',
        id,
        { filiais: items },
      );
    });
    return this.utilizador(id, actor);
  }
  async permissoesEfetivas(id: string, actor: Actor) {
    await this.ownUser(id, actor);
    const [mapa, perfis, excecoes, admins] = await Promise.all([
      this.permissoes.efetivas(id),
      this.db.query<{ codigo: string; perfilId: string; perfilNome: string }[]>(
        `SELECT p.codigo,pf.id AS "perfilId",pf.nome AS "perfilNome"
         FROM utilizador_perfil up JOIN perfil pf ON pf.id=up.perfil_id AND pf.ativo=true AND pf.eliminado_em IS NULL
         JOIN perfil_permissao pp ON pp.perfil_id=pf.id JOIN permissao p ON p.id=pp.permissao_id
         WHERE up.utilizador_id=$1 AND pf.escola_id=$2`,
        [id, actor.escolaId],
      ),
      this.db.query<
        { codigo: string; efeito: 'ALLOW' | 'DENY'; expiraEm: Date | null }[]
      >(
        `SELECT p.codigo,up.efeito,up.expira_em AS "expiraEm" FROM utilizador_permissao up
         JOIN permissao p ON p.id=up.permissao_id WHERE up.utilizador_id=$1`,
        [id],
      ),
      this.db.query<{ id: string; filialId: string | null }[]>(
        `SELECT pf.id,up.filial_id AS "filialId" FROM utilizador_perfil up JOIN perfil pf ON pf.id=up.perfil_id
        WHERE up.utilizador_id=$1 AND pf.escola_id=$2 AND pf.chave='ADMINISTRADOR'
          AND pf.ativo=true AND pf.eliminado_em IS NULL`,
        [id, actor.escolaId],
      ),
    ]);
    const vigentes = excecoes.filter(
      (e) => !e.expiraEm || e.expiraEm > new Date(),
    );
    const permissoes = [...mapa.values()].map((c) => ({
      ...c,
      origens: [
        ...perfis
          .filter((p) => p.codigo === c.codigo)
          .map((p) => ({
            tipo: 'PERFIL',
            perfilId: p.perfilId,
            nome: p.perfilNome,
          })),
        ...(!perfis.some((p) => p.codigo === c.codigo)
          ? admins.map((a) => ({
              tipo: 'ADMINISTRADOR',
              perfilId: a.id,
              filialId: a.filialId,
            }))
          : []),
        ...vigentes
          .filter((e) => e.codigo === c.codigo && e.efeito === 'ALLOW')
          .map(() => ({ tipo: 'ALLOW' })),
      ],
    }));
    const negadas = vigentes
      .filter((e) => e.efeito === 'DENY')
      .map((e) => ({ codigo: e.codigo, origem: 'DENY' }));
    return { permissoes, negadas };
  }
  async substituirExcecoes(
    id: string,
    items: ExcecaoPermissaoDto[],
    actor: Actor,
  ) {
    await this.ownUser(id, actor);
    const mapa = await this.permissoes.efetivas(actor.id);
    const filiais = await this.db.query<{ filial_id: string }[]>(
      'SELECT filial_id FROM utilizador_filial WHERE utilizador_id=$1',
      [id],
    );
    const seen = new Set<string>();
    for (const item of items) {
      if (seen.has(item.codigo))
        throw new ConflictException({
          codigo: 'REGISTO_DUPLICADO',
          message: 'Permissão repetida',
        });
      seen.add(item.codigo);
      if (!PERMISSOES_CATALOGO.some((p) => p.codigo === item.codigo))
        throw new NotFoundException();
      if (item.efeito === 'ALLOW')
        this.assertGrant(
          mapa,
          item.codigo,
          item.escopo,
          undefined,
          filiais.map((f) => f.filial_id),
        );
    }
    await this.db.transaction(async (m) => {
      await m.query('DELETE FROM utilizador_permissao WHERE utilizador_id=$1', [
        id,
      ]);
      for (const p of items)
        await m.query(
          `INSERT INTO utilizador_permissao (utilizador_id,permissao_id,efeito,escopo,motivo,expira_em,criado_por)
        SELECT $1,id,$3,$4,$5,$6,$7 FROM permissao WHERE codigo=$2`,
          [
            id,
            p.codigo,
            p.efeito,
            p.escopo,
            p.motivo ?? null,
            p.expiraEm ?? null,
            actor.id,
          ],
        );
      await this.bump(m, id);
      await this.audit(
        m,
        actor,
        'utilizador.permissao_alterada',
        'utilizador',
        id,
        { permissoes: items },
      );
    });
    return this.utilizador(id, actor);
  }
  async catalogo() {
    const rows = await this.db.query<
      { codigo: string; modulo: string; descricao: string; sensivel: boolean }[]
    >(
      'SELECT codigo,modulo,descricao,sensivel FROM permissao ORDER BY modulo,codigo',
    );
    const grupos: Record<string, typeof rows> = {};
    for (const item of rows) (grupos[item.modulo] ??= []).push(item);
    return grupos;
  }
  async perfis(q: PerfisQueryDto, actor: Actor) {
    const params: unknown[] = [actor.escolaId];
    let where = 'escola_id=$1 AND eliminado_em IS NULL';
    if (q.search?.trim()) {
      params.push(`%${q.search.trim().replace(/[\\%_]/g, '\\$&')}%`);
      where += ` AND (nome ILIKE $${params.length} ESCAPE '\\' OR descricao ILIKE $${params.length} ESCAPE '\\')`;
    }
    for (const [coluna, valor] of [
      ['ativo', q.ativo],
      ['e_sistema', q.eSistema],
    ] as const) {
      if (valor !== undefined) {
        params.push(valor === 'true');
        where += ` AND ${coluna}=$${params.length}`;
      }
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT id,chave,nome,descricao,e_sistema AS "eSistema",protegido,ativo FROM perfil
        WHERE ${where} ORDER BY nome LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM perfil WHERE ${where}`,
        params,
      ),
    ]);
    const total = Number(count[0].total);
    return {
      data,
      meta: {
        page: q.page,
        limit: q.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / q.limit)),
        hasNext: q.page * q.limit < total,
        hasPrev: q.page > 1,
      },
    };
  }
  async perfil(id: string, actor: Actor) {
    const p = await this.ownProfile(id, actor);
    const perms = await this.db.query<PermissaoAtribuidaDto[]>(
      `SELECT x.codigo,pp.escopo FROM perfil_permissao pp JOIN permissao x ON x.id=pp.permissao_id WHERE pp.perfil_id=$1 ORDER BY x.codigo`,
      [id],
    );
    return { ...p, permissoes: perms };
  }
  async criarPerfil(dto: CriarPerfilDto, actor: Actor) {
    await this.validatePermissions(dto.permissoes, actor);
    const id = await this.db.transaction(async (m) => {
      const rows = await m.query<{ id: string }[]>(
        `INSERT INTO perfil (escola_id,nome,descricao) VALUES ($1,$2,$3) RETURNING id`,
        [actor.escolaId, dto.nome, dto.descricao ?? null],
      );
      await this.insertProfilePermissions(m, rows[0].id, dto.permissoes);
      await this.audit(m, actor, 'perfil.criado', 'perfil', rows[0].id, dto);
      return rows[0].id;
    });
    return this.perfil(id, actor);
  }
  private async insertProfilePermissions(
    m: EntityManager,
    id: string,
    items: PermissaoAtribuidaDto[],
  ) {
    for (const p of items)
      await m.query(
        `INSERT INTO perfil_permissao (perfil_id,permissao_id,escopo)
      SELECT $1,id,$3 FROM permissao WHERE codigo=$2`,
        [id, p.codigo, p.escopo],
      );
  }
  async editarPerfil(id: string, dto: EditarPerfilDto, actor: Actor) {
    const p = await this.ownProfile(id, actor);
    if (p.protegido)
      throw new ForbiddenException({
        codigo: 'PERFIL_PROTEGIDO',
        message: 'Perfil protegido',
      });
    await this.db.transaction(async (m) => {
      await m.query(
        'UPDATE perfil SET nome=COALESCE($2,nome),descricao=COALESCE($3,descricao) WHERE id=$1',
        [id, dto.nome ?? null, dto.descricao ?? null],
      );
      await this.audit(m, actor, 'perfil.editado', 'perfil', id, dto);
    });
    return this.perfil(id, actor);
  }
  async substituirPermissoesPerfil(
    id: string,
    items: PermissaoAtribuidaDto[],
    actor: Actor,
  ) {
    const p = await this.ownProfile(id, actor);
    if (p.protegido)
      throw new ForbiddenException({
        codigo: 'PERFIL_PROTEGIDO',
        message: 'Perfil protegido',
      });
    await this.validatePermissions(items, actor);
    await this.db.transaction(async (m) => {
      await m.query('DELETE FROM perfil_permissao WHERE perfil_id=$1', [id]);
      await this.insertProfilePermissions(m, id, items);
      await m.query(
        `UPDATE utilizador SET perm_version=perm_version+1 WHERE id IN
        (SELECT utilizador_id FROM utilizador_perfil WHERE perfil_id=$1)`,
        [id],
      );
      this.permissoes.invalidate();
      await this.audit(m, actor, 'perfil.permissoes_alteradas', 'perfil', id, {
        permissoes: items,
      });
    });
    return this.perfil(id, actor);
  }
  async duplicarPerfil(id: string, actor: Actor) {
    const original = await this.perfil(id, actor);
    return this.criarPerfil(
      {
        nome: `${original.nome} (cópia)`,
        permissoes: original.permissoes,
      },
      actor,
    );
  }
  async eliminarPerfil(id: string, actor: Actor) {
    const p = await this.ownProfile(id, actor);
    if (p.protegido)
      throw new ForbiddenException({
        codigo: 'PERFIL_PROTEGIDO',
        message: 'Perfil protegido',
      });
    await this.db.transaction(async (m) => {
      const used = await m.query<{ id: string }[]>(
        'SELECT id FROM utilizador_perfil WHERE perfil_id=$1 LIMIT 1',
        [id],
      );
      if (used.length)
        throw new ConflictException({
          codigo: 'PERFIL_EM_USO',
          message: 'Perfil em uso',
        });
      await m.query(
        'UPDATE perfil SET eliminado_em=now(),ativo=false WHERE id=$1',
        [id],
      );
      await this.audit(m, actor, 'perfil.eliminado', 'perfil', id, {});
    });
  }
  async auditoria(
    q: PaginacaoQueryDto,
    actor: Actor,
    utilizadorId?: string,
    entidade?: string,
    acao?: string,
    de?: string,
    ate?: string,
  ) {
    const params: unknown[] = [actor.escolaId];
    let where = 'escola_id=$1';
    for (const [field, value] of [
      ['utilizador_id', utilizadorId],
      ['entidade', entidade],
      ['acao', acao],
    ] as const)
      if (value) {
        params.push(value);
        where += ` AND ${field}=$${params.length}`;
      }
    if (de) {
      params.push(de);
      where += ` AND criado_em >= $${params.length}`;
    }
    if (ate) {
      params.push(ate);
      where += ` AND criado_em < ($${params.length}::date + interval '1 day')`;
    }
    const [data, count] = await Promise.all([
      this.db.query<Record<string, unknown>[]>(
        `SELECT id,utilizador_id AS "utilizadorId",acao,entidade,entidade_id AS "entidadeId",dados_antes AS "dadosAntes",dados_depois AS "dadosDepois",criado_em AS "criadoEm"
        FROM auditoria WHERE ${where} ORDER BY criado_em DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      this.db.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM auditoria WHERE ${where}`,
        params,
      ),
    ]);
    const total = Number(count[0].total);
    return {
      data,
      meta: {
        page: q.page,
        limit: q.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / q.limit)),
        hasNext: q.page * q.limit < total,
        hasPrev: q.page > 1,
      },
    };
  }
}
