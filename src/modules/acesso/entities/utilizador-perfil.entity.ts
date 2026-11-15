import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Filial } from '../../escolas/entities/filial.entity';
import { Perfil } from './perfil.entity';
import { Utilizador } from './utilizador.entity';

@Entity('utilizador_perfil')
export class UtilizadorPerfil {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'utilizador_id' })
  utilizadorId!: string;

  @Column({ type: 'uuid', name: 'perfil_id' })
  perfilId!: string;

  @Column({ type: 'uuid', name: 'filial_id', nullable: true })
  filialId!: string | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'utilizador_id' })
  utilizador?: Utilizador;

  @ManyToOne(() => Perfil, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'perfil_id' })
  perfil?: Perfil;

  @ManyToOne(() => Filial, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'filial_id' })
  filial?: Filial;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
