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
import { Matricula } from '../../matriculas/entities/matricula.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('processo_carta')
export class ProcessoCarta {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'matricula_id' })
  matriculaId!: string;

  @Column({ type: 'varchar', name: 'estado', length: 15 })
  estado!: string;

  @Column({
    type: 'varchar',
    name: 'numero_processo',
    length: 60,
    nullable: true,
  })
  numeroProcesso!: string | null;

  @Column({ type: 'date', name: 'data_submissao', nullable: true })
  dataSubmissao!: string | null;

  @Column({ type: 'date', name: 'data_emissao', nullable: true })
  dataEmissao!: string | null;

  @Column({ type: 'date', name: 'data_entrega', nullable: true })
  dataEntrega!: string | null;

  @Column({ type: 'text', name: 'observacoes', nullable: true })
  observacoes!: string | null;

  @Column({ type: 'uuid', name: 'atualizado_por', nullable: true })
  atualizadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Matricula, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'matricula_id' })
  matricula?: Matricula;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'atualizado_por' })
  atualizado?: Utilizador;
}
