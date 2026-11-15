import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ClsService, ClsStore } from 'nestjs-cls';
import { Concessao } from '../../modules/acesso/resolver-permissoes';

export interface PedidoContexto extends ClsStore {
  escolaId: string | null;
  utilizadorId: string;
  requestId: string;
  tipoUtilizador?: 'ESCOLA' | 'PLATAFORMA';
  concessoes?: Map<string, Concessao>;
}
@Injectable()
export class TenantContext {
  constructor(private readonly cls: ClsService<PedidoContexto>) {}

  run<T>(context: PedidoContexto, callback: () => T): T {
    return this.cls.runWith(context, callback);
  }
  get escolaId(): string {
    const value = this.cls.get('escolaId');
    if (!value) throw new UnauthorizedException('Escola não identificada');
    return value;
  }
  get utilizadorId(): string {
    const value = this.cls.get('utilizadorId');
    if (!value) throw new UnauthorizedException('Utilizador não identificado');
    return value;
  }
  get requestId(): string | undefined {
    return this.cls.get('requestId');
  }
  setUtilizador(
    utilizadorId: string,
    escolaId: string | null,
    tipoUtilizador: 'ESCOLA' | 'PLATAFORMA',
  ): void {
    this.cls.set('utilizadorId', utilizadorId);
    this.cls.set('escolaId', escolaId);
    this.cls.set('tipoUtilizador', tipoUtilizador);
  }
  setConcessoes(concessoes: Map<string, Concessao>): void {
    this.cls.set('concessoes', concessoes);
  }
  concessao(codigo: string): Concessao | undefined {
    return this.cls.get('concessoes')?.get(codigo);
  }
  where<T extends object>(extra: T): T & { escolaId: string } {
    return { ...extra, escolaId: this.escolaId };
  }
  garantirEscola(escolaId: string): void {
    if (escolaId !== this.escolaId)
      throw new NotFoundException('Registo não encontrado');
  }
}
