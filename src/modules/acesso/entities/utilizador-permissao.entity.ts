import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Permissao } from './permissao.entity';
import { Utilizador } from './utilizador.entity';

@Entity('utilizador_permissao')
export class UtilizadorPermissao {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'utilizador_id' })
  utilizadorId!: string;

  @Column({ type: 'uuid', name: 'permissao_id' })
  permissaoId!: string;

  @Column({ type: 'varchar', name: 'efeito', length: 5 })
  efeito!: string;

  @Column({ type: 'varchar', name: 'escopo', length: 10 })
  escopo!: string;

  @Column({ type: 'varchar', name: 'motivo', length: 300, nullable: true })
  motivo!: string | null;

  @Column({ type: 'timestamptz', name: 'expira_em', nullable: true })
  expiraEm!: Date | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'utilizador_id' })
  utilizador?: Utilizador;

  @ManyToOne(() => Permissao, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'permissao_id' })
  permissao?: Permissao;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
