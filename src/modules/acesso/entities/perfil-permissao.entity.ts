import {
  Entity,
  Column,
  PrimaryColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Perfil } from './perfil.entity';
import { Permissao } from './permissao.entity';

@Entity('perfil_permissao')
export class PerfilPermissao {
  @PrimaryColumn({ type: 'uuid', name: 'perfil_id' })
  perfilId!: string;

  @PrimaryColumn({ type: 'uuid', name: 'permissao_id' })
  permissaoId!: string;

  @Column({ type: 'varchar', name: 'escopo', length: 10 })
  escopo!: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @ManyToOne(() => Perfil, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'perfil_id' })
  perfil?: Perfil;

  @ManyToOne(() => Permissao, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'permissao_id' })
  permissao?: Permissao;
}
