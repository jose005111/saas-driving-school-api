import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';
import { Plano } from './plano.entity';

@Entity('subscricao')
export class Subscricao {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'plano_id' })
  planoId!: string;

  @Column({ type: 'varchar', name: 'estado', length: 12 })
  estado!: string;

  @Column({ type: 'date', name: 'inicio' })
  inicio!: string;

  @Column({ type: 'date', name: 'fim', nullable: true })
  fim!: string | null;

  @Column({ type: 'date', name: 'proxima_cobranca', nullable: true })
  proximaCobranca!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Plano, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'plano_id' })
  plano?: Plano;
}
