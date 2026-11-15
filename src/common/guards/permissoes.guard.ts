import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissoesService } from '../../modules/acesso/permissoes.service';
import { AuthRequest } from './jwt-auth.guard';
import { TenantContext } from '../tenant/tenant-context';

@Injectable()
export class PermissoesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissoes: PermissoesService,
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
    if (
      this.reflector.getAllAndOverride<boolean>('plataforma', [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      if (req.user?.tipo !== 'PLATAFORMA')
        throw new ForbiddenException({
          codigo: 'SEM_PERMISSAO',
          message: 'Acesso restrito à plataforma',
        });
      return true;
    }
    const exigidas = this.reflector.getAllAndOverride<string[]>('permissoes', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!exigidas?.length) return true;
    if (req.user?.tipo !== 'ESCOLA')
      throw new ForbiddenException({
        codigo: 'SEM_PERMISSAO',
        message: 'Sem permissão',
      });
    const mapa = await this.permissoes.efetivas(
      req.user.id,
      req.user.permVersion,
    );
    const faltam = exigidas.filter((c) => !mapa.has(c));
    if (faltam.length)
      throw new ForbiddenException({
        codigo: 'SEM_PERMISSAO',
        message: 'Sem permissão para esta ação',
        detalhes: { faltam },
      });
    req.concessoes = mapa;
    this.tenant.setConcessoes(mapa);
    return true;
  }
}
