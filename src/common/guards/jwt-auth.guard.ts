import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { DataSource } from 'typeorm';
import { TenantContext } from '../tenant/tenant-context';

export interface UtilizadorAutenticado {
  id: string;
  escolaId: string | null;
  tipo: 'ESCOLA' | 'PLATAFORMA';
  permVersion: number;
}
interface TokenPayload {
  sub: string;
  esc: string | null;
  tp: 'ESCOLA' | 'PLATAFORMA';
  pv: number;
}
interface UserRow {
  id: string;
  escola_id: string | null;
  tipo: 'ESCOLA' | 'PLATAFORMA';
  perm_version: number;
  ativo: boolean;
  estado: string | null;
}
export interface AuthRequest extends Request {
  user?: UtilizadorAutenticado;
  concessoes?: Map<
    string,
    import('../../modules/acesso/resolver-permissoes').Concessao
  >;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly db: DataSource,
    private readonly tenant: TenantContext,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>('publico', [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const match = /^Bearer (\S+)$/i.exec(req.header('authorization') ?? '');
    if (!match)
      throw new UnauthorizedException({
        codigo: 'NAO_AUTENTICADO',
        message: 'Autenticação necessária',
      });
    let payload: TokenPayload;
    try {
      payload = await this.jwt.verifyAsync<TokenPayload>(match[1], {
        secret: process.env.JWT_ACCESS_SECRET,
      });
    } catch {
      throw new UnauthorizedException({
        codigo: 'TOKEN_INVALIDO',
        message: 'Token inválido ou expirado',
      });
    }
    const rows = await this.db.query<UserRow[]>(
      `SELECT u.id,u.escola_id,u.tipo,u.perm_version,u.ativo,e.estado
       FROM utilizador u LEFT JOIN escola e ON e.id=u.escola_id AND e.eliminado_em IS NULL
       WHERE u.id=$1 AND u.eliminado_em IS NULL`,
      [payload.sub],
    );
    const user = rows[0];
    if (
      !user ||
      !user.ativo ||
      (user.tipo === 'ESCOLA' &&
        !['ATIVA', 'PENDENTE'].includes(user.estado ?? ''))
    )
      throw new UnauthorizedException({
        codigo: 'TOKEN_INVALIDO',
        message: 'Sessão inválida',
      });
    if (
      user.perm_version !== payload.pv ||
      user.escola_id !== payload.esc ||
      user.tipo !== payload.tp
    )
      throw new UnauthorizedException({
        codigo: 'TOKEN_DESATUALIZADO',
        message: 'Token desatualizado',
      });
    const prefix = `/${process.env.API_PREFIX ?? 'api/v1'}`;
    if (
      user.tipo === 'PLATAFORMA' &&
      !req.path.startsWith(`${prefix}/plataforma`) &&
      !req.path.startsWith(`${prefix}/auth/`)
    )
      throw new UnauthorizedException({
        codigo: 'ACESSO_RESTRITO',
        message: 'Acesso restrito à plataforma',
      });
    req.user = {
      id: user.id,
      escolaId: user.escola_id,
      tipo: user.tipo,
      permVersion: user.perm_version,
    };
    this.tenant.setUtilizador(user.id, user.escola_id, user.tipo);
    return true;
  }
}
