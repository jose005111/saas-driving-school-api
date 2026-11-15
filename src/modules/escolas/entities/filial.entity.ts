import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from './escola.entity';

@Entity('filial')
export class Filial {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'varchar', name: 'codigo', length: 20 })
  codigo!: string;

  @Column({ type: 'varchar', name: 'nome', length: 150 })
  nome!: string;

  @Column({ type: 'varchar', name: 'endereco', length: 300, nullable: true })
  endereco!: string | null;

  @Column({ type: 'varchar', name: 'provincia', length: 80, nullable: true })
  provincia!: string | null;

  @Column({ type: 'varchar', name: 'municipio', length: 80, nullable: true })
  municipio!: string | null;

  @Column({ type: 'varchar', name: 'telefone', length: 30, nullable: true })
  telefone!: string | null;

  @Column({ type: 'citext', name: 'email', nullable: true })
  email!: string | null;

  @Column({ type: 'boolean', name: 'principal' })
  principal!: boolean;

  @Column({ type: 'boolean', name: 'ativa' })
  ativa!: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @DeleteDateColumn({
    type: 'timestamptz',
    name: 'eliminado_em',
    nullable: true,
  })
  eliminadoEm!: Date | null;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;
}
