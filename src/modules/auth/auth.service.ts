import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  Inject,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { compare, hash } from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { PermissoesService } from '../acesso/permissoes.service';
import { STORAGE_PORT } from '../../infra/storage/storage.port';
import type { StoragePort } from '../../infra/storage/storage.port';

interface LoginRow {
  id: string;
  escola_id: string | null;
  tipo: 'ESCOLA' | 'PLATAFORMA';
  nome: string;
  email: string;
  senha_hash: string;
  ativo: boolean;
  perm_version: number;
  estado: string | null;
  deve_alterar_senha: boolean;
}
interface SessionRow {
  id: string;
  familia_id: string;
  utilizador_id: string;
  revogado_em: Date | null;
  expira_em: Date;
}
const sha = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DataSource,
    private readonly jwt: JwtService,
    private readonly permissoes: PermissoesService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  private async accessToken(user: LoginRow): Promise<string> {
    return this.jwt.signAsync(
      {
        sub: user.id,
        esc: user.escola_id,
        tp: user.tipo,
        pv: user.perm_version,
      },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: 900 },
    );
  }
  private async user(id: string): Promise<LoginRow | undefined> {
    const rows = await this.db.query<LoginRow[]>(
      `SELECT u.id,u.escola_id,u.tipo,u.nome,u.email,u.senha_hash,u.ativo,u.perm_version,
              u.deve_alterar_senha,e.estado
       FROM utilizador u LEFT JOIN escola e ON e.id=u.escola_id AND e.eliminado_em IS NULL
       WHERE u.id=$1 AND u.eliminado_em IS NULL`,
      [id],
    );
    return rows[0];
  }
  private valido(user: LoginRow | undefined): user is LoginRow {
    return (
      !!user &&
      user.ativo &&
      (user.tipo === 'PLATAFORMA' ||
        ['ATIVA', 'PENDENTE'].includes(user.estado ?? ''))
    );
  }
  async login(
    email: string,
    senha: string,
    ip: string | null,
    agent: string | null,
  ) {
    const rows = await this.db.query<LoginRow[]>(
      `SELECT u.id,u.escola_id,u.tipo,u.nome,u.email,u.senha_hash,u.ativo,u.perm_version,
              u.deve_alterar_senha,e.estado
       FROM utilizador u LEFT JOIN escola e ON e.id=u.escola_id AND e.eliminado_em IS NULL
       WHERE u.email=$1 AND u.eliminado_em IS NULL`,
      [email.trim().toLowerCase()],
    );
    const user = rows[0];
    if (!this.valido(user) || !(await compare(senha, user.senha_hash)))
      throw new UnauthorizedException({
        codigo: 'CREDENCIAIS_INVALIDAS',
        message: 'Credenciais inválidas',
      });
    const refresh = randomBytes(32).toString('hex');
    const familia = randomUUID();
    const expira = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    await this.db.transaction(async (manager) => {
      await manager.query(
        `INSERT INTO sessao_refresh_token (utilizador_id,familia_id,token_hash,expira_em,ip,user_agent)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [user.id, familia, sha(refresh), expira, ip, agent],
      );
      await manager.query(
        'UPDATE utilizador SET ultimo_login_em=now() WHERE id=$1',
        [user.id],
      );
      await manager.query(
        `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id,ip,user_agent)
         VALUES ($1,$2,'auth.login','utilizador',$5,$3,$4)`,
        [user.escola_id, user.id, ip, agent, user.id],
      );
    });
    return { accessToken: await this.accessToken(user), refreshToken: refresh };
  }
  async refresh(
    token: string | undefined,
    ip: string | null,
    agent: string | null,
  ) {
    if (!token)
      throw new UnauthorizedException({
        codigo: 'SESSAO_INVALIDA',
        message: 'Sessão inválida',
      });
    const novo = randomBytes(32).toString('hex');
    const resultado = await this.db.transaction(async (manager) => {
      const sessions = await manager.query<SessionRow[]>(
        'SELECT * FROM sessao_refresh_token WHERE token_hash=$1 FOR UPDATE',
        [sha(token)],
      );
      const session = sessions[0];
      if (!session) return { erro: 'SESSAO_INVALIDA' } as const;
      if (session.revogado_em) {
        await manager.query(
          'UPDATE sessao_refresh_token SET revogado_em=now() WHERE familia_id=$1 AND revogado_em IS NULL',
          [session.familia_id],
        );
        return { erro: 'SESSAO_REVOGADA' } as const;
      }
      if (session.expira_em <= new Date())
        return { erro: 'SESSAO_INVALIDA' } as const;
      const user = await this.user(session.utilizador_id);
      if (!this.valido(user)) return { erro: 'SESSAO_INVALIDA' } as const;
      const inserted = await manager.query<{ id: string }[]>(
        `INSERT INTO sessao_refresh_token (utilizador_id,familia_id,token_hash,expira_em,ip,user_agent)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [
          session.utilizador_id,
          session.familia_id,
          sha(novo),
          new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          ip,
          agent,
        ],
      );
      await manager.query(
        'UPDATE sessao_refresh_token SET revogado_em=now(), substituido_por=$2 WHERE id=$1',
        [session.id, inserted[0].id],
      );
      return { user };
    });
    if ('erro' in resultado)
      throw new UnauthorizedException({
        codigo: resultado.erro,
        message: 'Sessão inválida',
      });
    return {
      accessToken: await this.accessToken(resultado.user),
      refreshToken: novo,
    };
  }
  async logout(
    token: string | undefined,
    user: UtilizadorAutenticado,
  ): Promise<void> {
    if (!token) return;
    await this.db.transaction(async (manager) => {
      const rows = await manager.query<SessionRow[]>(
        'SELECT * FROM sessao_refresh_token WHERE token_hash=$1 AND utilizador_id=$2',
        [sha(token), user.id],
      );
      if (rows[0])
        await manager.query(
          'UPDATE sessao_refresh_token SET revogado_em=now() WHERE familia_id=$1 AND revogado_em IS NULL',
          [rows[0].familia_id],
        );
      await manager.query(
        `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id)
        VALUES ($1,$2,'auth.logout','utilizador',$3)`,
        [user.escolaId, user.id, user.id],
      );
    });
  }
  async alterarSenha(
    user: UtilizadorAutenticado,
    senhaAtual: string,
    novaSenha: string,
  ): Promise<void> {
    const atual = await this.user(user.id);
    if (!atual || !(await compare(senhaAtual, atual.senha_hash)))
      throw new UnauthorizedException({
        codigo: 'CREDENCIAIS_INVALIDAS',
        message: 'Senha atual inválida',
      });
    if (senhaAtual === novaSenha)
      throw new ConflictException({
        codigo: 'SENHA_REPETIDA',
        message: 'Escolha uma senha diferente',
      });
    const senhaHash = await hash(novaSenha, 12);
    await this.db.transaction(async (manager) => {
      await manager.query(
        'UPDATE utilizador SET senha_hash=$2,deve_alterar_senha=false,perm_version=perm_version+1 WHERE id=$1',
        [user.id, senhaHash],
      );
      await manager.query(
        'UPDATE sessao_refresh_token SET revogado_em=now() WHERE utilizador_id=$1 AND revogado_em IS NULL',
        [user.id],
      );
      await manager.query(
        `INSERT INTO auditoria (escola_id,utilizador_id,acao,entidade,entidade_id)
        VALUES ($1,$2,'auth.senha_alterada','utilizador',$3)`,
        [user.escolaId, user.id, user.id],
      );
    });
  }
  async me(user: UtilizadorAutenticado) {
    const atual = await this.user(user.id);
    if (!atual) throw new UnauthorizedException();
    const perfis = await this.db.query<
      {
        id: string;
        chave: string | null;
        nome: string;
        filialId: string | null;
      }[]
    >(
      `SELECT p.id,p.chave,p.nome,up.filial_id AS "filialId" FROM utilizador_perfil up
       JOIN perfil p ON p.id=up.perfil_id AND p.eliminado_em IS NULL WHERE up.utilizador_id=$1`,
      [user.id],
    );
    const filiais = await this.db.query<{ id: string; nome: string }[]>(
      `SELECT f.id,f.nome FROM utilizador_filial uf JOIN filial f ON f.id=uf.filial_id
       WHERE uf.utilizador_id=$1 AND f.eliminado_em IS NULL`,
      [user.id],
    );
    const escolas = user.escolaId
      ? await this.db.query<Record<string, unknown>[]>(
          `SELECT e.id,e.nome,e.slug,e.estado,e.onboarding_passos AS "onboardingPassos",
              (e.onboarding_concluido_em IS NOT NULL) AS "onboardingConcluido",
              i.cor_primaria AS "corPrimaria",i.cor_secundaria AS "corSecundaria",
              i.cor_destaque AS "corDestaque",i.tema_padrao AS "temaPadrao",i.fonte,
              i.logo_key AS "logoKey",i.logo_escuro_key AS "logoEscuroKey",
              i.favicon_key AS "faviconKey"
       FROM escola e LEFT JOIN escola_identidade i ON i.escola_id=e.id WHERE e.id=$1`,
          [user.escolaId],
        )
      : [];
    const e = escolas[0];
    const url = (key: unknown) =>
      typeof key === 'string' && key
        ? this.storage.getSignedUrl(key, 3600)
        : Promise.resolve(null);
    const escola = e
      ? {
          id: e.id,
          nome: e.nome,
          slug: e.slug,
          estado: e.estado,
          onboardingConcluido: e.onboardingConcluido,
          onboardingPassos: e.onboardingPassos,
          identidade: {
            corPrimaria: e.corPrimaria,
            corSecundaria: e.corSecundaria,
            corDestaque: e.corDestaque,
            temaPadrao: e.temaPadrao,
            fonte: e.fonte,
            logoUrl: await url(e.logoKey),
            logoEscuroUrl: await url(e.logoEscuroKey),
            faviconUrl: await url(e.faviconKey),
          },
        }
      : null;
    const mapa =
      user.tipo === 'ESCOLA'
        ? await this.permissoes.efetivas(user.id, user.permVersion)
        : new Map();
    return {
      utilizador: {
        id: atual.id,
        nome: atual.nome,
        email: atual.email,
        tipo: atual.tipo,
        deveAlterarSenha: atual.deve_alterar_senha,
      },
      escola,
      perfis,
      filiais,
      permissoes: [...mapa.values()],
    };
  }
}
