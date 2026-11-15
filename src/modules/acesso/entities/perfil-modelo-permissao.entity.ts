import { Entity, Column, PrimaryColumn, ManyToOne, JoinColumn } from 'typeorm';
import { PerfilModelo } from './perfil-modelo.entity';
import { Permissao } from './permissao.entity';

@Entity('perfil_modelo_permissao')
export class PerfilModeloPermissao {
  @PrimaryColumn({ type: 'varchar', name: 'perfil_modelo_chave', length: 40 })
  perfilModeloChave!: string;

  @PrimaryColumn({ type: 'uuid', name: 'permissao_id' })
  permissaoId!: string;

  @Column({ type: 'varchar', name: 'escopo', length: 10 })
  escopo!: string;

  @ManyToOne(() => PerfilModelo, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'perfil_modelo_chave' })
  perfilModeloCh?: PerfilModelo;

  @ManyToOne(() => Permissao, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'permissao_id' })
  permissao?: Permissao;
}
