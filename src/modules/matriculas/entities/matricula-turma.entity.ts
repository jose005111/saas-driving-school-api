import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';
import { Matricula } from './matricula.entity';
import { Turma } from '../../turmas/entities/turma.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('matricula_turma')
export class MatriculaTurma {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'matricula_id' })
  matriculaId!: string;

  @Column({ type: 'uuid', name: 'turma_id' })
  turmaId!: string;

  @Column({ type: 'date', name: 'entrada_em' })
  entradaEm!: string;

  @Column({ type: 'date', name: 'saida_em', nullable: true })
  saidaEm!: string | null;

  @Column({
    type: 'varchar',
    name: 'motivo_saida',
    length: 300,
    nullable: true,
  })
  motivoSaida!: string | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Matricula, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'matricula_id' })
  matricula?: Matricula;

  @ManyToOne(() => Turma, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'turma_id' })
  turma?: Turma;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
